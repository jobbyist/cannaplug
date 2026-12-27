import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  assertInventoryConsistent,
  attempt,
  cash,
  connect,
  failedWith,
  key,
  mkProduct,
  mkUser,
  receive,
  rpc,
  sell,
  uid,
  val,
  type Sql,
} from "./helpers";

/** 20261227003000: budtenders add tills at their own store; an admin moves a closed till session to its real store. */
describe.skipIf(!DB_URL)("tills per store and moving a session (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let main: string;
  let other: string;
  let manager: string;
  let mainBud: string;
  let otherBud: string;
  let bothBud: string;
  let otherDrawer: string;
  const tag = uid().slice(0, 8);

  const addTill = (actor: string, name: string, store: string | null, tx: Sql = sql) =>
    rpc(tx, "pos_upsert_drawer", actor, null, name, null, true, store);
  const move = (session: string, drawer: string, actor = admin, k = key("mv"), tx: Sql = sql) =>
    rpc(tx, "pos_move_session", actor, session, drawer, "Rung up at the wrong store", k);
  const onHand = async (product: string, store: string) =>
    Number(
      await val(sql`SELECT COALESCE(sum(qty_on_hand), 0) FROM public.inventory_batches
                    WHERE product_id = ${product} AND store_id = ${store}`),
    );

  beforeAll(async () => {
    sql = connect(6);
    admin = await mkUser(sql, "admin");
    main = await val(sql`SELECT public._default_store_id()`);
    other = (
      await rpc(
        sql,
        "admin_store_save",
        admin,
        null,
        `mv-${tag}`,
        `Moved ${tag}`,
        "1 Test Rd",
        null,
        "9-5",
        true,
        key("st"),
      )
    ).id;
    manager = await mkUser(sql, "manager");
    mainBud = await mkUser(sql, "budtender");
    otherBud = await mkUser(sql, "budtender");
    bothBud = await mkUser(sql, "budtender");
    await rpc(sql, "admin_staff_store_set", admin, otherBud, `{${other}}`, key("ss"));
    await rpc(sql, "admin_staff_store_set", admin, bothBud, `{${main},${other}}`, key("ss"));
    otherDrawer = (await addTill(otherBud, `Counter ${tag}`, other)).drawer_id;
  });
  afterAll(async () => {
    await sql.end();
  });

  /** A closed session at the main store with one completed sale of two products and one voided sale. */
  async function wrongStoreSession(inOther: number) {
    const a = await mkProduct(sql, 50);
    const b = await mkProduct(sql, 20);
    await receive(sql, manager, a, 2, `A1-${uid().slice(0, 6)}`);
    await receive(sql, manager, a, 5, `A2-${uid().slice(0, 6)}`);
    await receive(sql, manager, b, 10);
    if (inOther) await receive(sql, admin, a, inOther, `O-${uid().slice(0, 6)}`, null, other);
    const d = (await addTill(bothBud, `Wrong ${uid().slice(0, 8)}`, main)).drawer_id;
    const session = (await rpc(sql, "pos_open_session", bothBud, d, 100, key("open"))).session_id;
    const sale = (
      await sell(
        sql,
        bothBud,
        session,
        [
          { product_id: a, quantity: 3 },
          { product_id: b, quantity: 1 },
        ],
        [cash(170)],
      )
    ).sale_id;
    const voided = (await sell(sql, bothBud, session, [{ product_id: b, quantity: 2 }], [cash(40)]))
      .sale_id;
    await rpc(sql, "pos_void_sale", manager, voided, "typed twice", key("void"));
    return { a, b, d, session, sale, voided };
  }
  const close = (session: string) =>
    rpc(sql, "pos_close_session", bothBud, session, 270, null, key("close"));

  it("a budtender adds a till at a store they work at, and nowhere else", async () => {
    expect(await val(sql`SELECT store_id FROM public.cash_drawers WHERE id = ${otherDrawer}`)).toBe(
      other,
    );
    expect(failedWith(await attempt(addTill(otherBud, `No ${tag}`, main)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(addTill(bothBud, `No ${tag}`, null)), "invalid_input")).toBe(
      true,
    );
    const customer = await mkUser(sql, "customer");
    expect(failedWith(await attempt(addTill(customer, `No ${tag}`, main)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(addTill(otherBud, "  ", other)), "invalid_input")).toBe(true);
    expect(
      await val(sql`SELECT count(*)::int FROM public.audit_log
                    WHERE action = 'cash_drawer_added' AND entity_id = ${otherDrawer} AND store_id = ${other}`),
    ).toBe(1);
  });

  it("renaming or switching a till off stays with managers", async () => {
    const edit = (actor: string) =>
      attempt(rpc(sql, "pos_upsert_drawer", actor, otherDrawer, `Counter ${tag}`, null, false));
    expect(failedWith(await edit(otherBud), "forbidden")).toBe(true);
    expect(
      await val(sql`SELECT is_active FROM public.cash_drawers WHERE id = ${otherDrawer}`),
    ).toBe(true);
  });

  it("two stores can use the same till name, one store cannot use it twice", async () => {
    await addTill(mainBud, `Front ${tag}`, null);
    await addTill(otherBud, `Front ${tag}`, null);
    expect(
      failedWith(await attempt(addTill(otherBud, `Front ${tag}`, null)), "drawer_name_taken"),
    ).toBe(true);
  });

  it("moves the session, its sales and its stock, and leaves the money exactly as it was", async () => {
    const s = await wrongStoreSession(10);
    await close(s.session);
    const money = () =>
      sql`SELECT s.receipt_number, s.total, s.subtotal, s.status, s.created_at, s.cashier_id,
                 (SELECT json_agg(json_build_object('m', t.method, 'a', t.amount) ORDER BY t.id) FROM public.pos_tenders t WHERE t.sale_id = s.id) AS tenders,
                 p.expected_cash, p.actual_cash, p.variance, p.sales_count
          FROM public.pos_sales s JOIN public.pos_sessions p ON p.id = s.session_id
          WHERE s.session_id = ${s.session} ORDER BY s.id`;
    const before = await money();
    expect(await onHand(s.a, main)).toBe(4);
    const k = key("mv");
    const r = await move(s.session, otherDrawer, admin, k);
    expect(r).toMatchObject({ sales: 2, total: 170, units: 4, units_not_counted_in: 1 });
    expect(await money()).toEqual(before);
    // Main has everything back; the other store sold 3 of 10, and 1 of b it had never counted in (net zero).
    expect(await onHand(s.a, main)).toBe(7);
    expect(await onHand(s.b, main)).toBe(10);
    expect(await onHand(s.a, other)).toBe(7);
    expect(await onHand(s.b, other)).toBe(0);
    expect(
      await val(
        sql`SELECT count(*)::int FROM public.pos_sales WHERE session_id = ${s.session} AND store_id = ${other}`,
      ),
    ).toBe(2);
    expect(
      await val(sql`SELECT count(*)::int FROM public.audit_log WHERE action = 'pos_session_moved' AND entity_id = ${s.session}
                    AND store_id IN (${main}, ${other})`),
    ).toBe(2);
    await assertInventoryConsistent(sql);

    // Asking again with the same key changes nothing.
    expect((await move(s.session, otherDrawer, admin, k)).replayed).toBe(true);
    expect(await onHand(s.a, other)).toBe(7);

    // The other store's staff can now read it, the first store's staff cannot.
    const seen = (u: string) =>
      asUser(sql, u, (tx) => tx`SELECT id FROM public.pos_sales WHERE id = ${s.sale}`);
    expect(await seen(otherBud)).toHaveLength(1);
    expect(await seen(mainBud)).toHaveLength(0);

    // Moving it back puts every batch where it started.
    await move(s.session, s.d);
    expect(await onHand(s.a, main)).toBe(4);
    expect(await onHand(s.b, main)).toBe(9);
    expect(await onHand(s.a, other)).toBe(10);
    await assertInventoryConsistent(sql);
  });

  it("never takes the moved stock from a batch that had expired", async () => {
    const s = await wrongStoreSession(0);
    const old = await receive(sql, admin, s.a, 8, `X-${uid().slice(0, 6)}`, null, other);
    await sql`UPDATE public.inventory_batches SET expires_at = now() - interval '1 day' WHERE id = ${old}`;
    await close(s.session);
    expect((await move(s.session, otherDrawer)).units_not_counted_in).toBe(4);
    expect(
      Number(await val(sql`SELECT qty_on_hand FROM public.inventory_batches WHERE id = ${old}`)),
    ).toBe(8);
    await assertInventoryConsistent(sql);
  });

  it("a refund after the move puts the stock back at the store the sale belongs to", async () => {
    const s = await wrongStoreSession(10);
    await close(s.session);
    await move(s.session, otherDrawer);
    const item = await val(
      sql`SELECT id FROM public.pos_sale_items WHERE sale_id = ${s.sale} AND product_id = ${s.a}`,
    );
    const open = (await rpc(sql, "pos_open_session", otherBud, otherDrawer, 500, key("open")))
      .session_id;
    await rpc(
      sql,
      "pos_refund_sale",
      admin,
      s.sale,
      open,
      [{ sale_item_id: item, quantity: 2 }],
      [cash(100)],
      "Changed mind",
      true,
      key("rf"),
    );
    expect(await onHand(s.a, other)).toBe(9);
    expect(await onHand(s.a, main)).toBe(7);
    // A session whose sales were refunded is not moved again.
    expect(failedWith(await attempt(move(s.session, s.d)), "has_refunds")).toBe(true);
    await rpc(sql, "pos_close_session", otherBud, open, 400, null, key("close"));
    await assertInventoryConsistent(sql);
  });

  it("refuses an open till, the same store, managers and budtenders; browsers cannot call it", async () => {
    const s = await wrongStoreSession(5);
    expect(failedWith(await attempt(move(s.session, otherDrawer)), "session_open")).toBe(true);
    await close(s.session);
    expect(failedWith(await attempt(move(s.session, s.d)), "invalid_input")).toBe(true);
    for (const who of [manager, bothBud])
      expect(failedWith(await attempt(move(s.session, otherDrawer, who)), "forbidden")).toBe(true);
    for (const role of ["anon", "authenticated"])
      expect(
        await val(
          sql`SELECT has_function_privilege(${role}, 'public.pos_move_session(uuid,uuid,uuid,text,text)', 'execute')`,
        ),
      ).toBe(false);
  });

  it("nothing else can change a sale's store or a session's till", async () => {
    const s = await wrongStoreSession(5);
    await close(s.session);
    const a = await attempt(
      sql`UPDATE public.pos_sales SET store_id = ${other} WHERE id = ${s.sale}`.then(() => 1),
    );
    expect(a.ok).toBe(false);
    const b = await attempt(
      sql`UPDATE public.pos_sessions SET drawer_id = ${otherDrawer} WHERE id = ${s.session}`.then(
        () => 1,
      ),
    );
    expect(b.ok).toBe(false);
  });

  it("mutation check: without the role and store rules, anyone's till and move would go through", async () => {
    const s = await wrongStoreSession(5);
    await close(s.session);
    const back = Symbol("rollback");
    let till = "";
    let moved = 0;
    await sql
      .begin(async (t) => {
        const tx = t as unknown as Sql;
        await tx`CREATE OR REPLACE FUNCTION public._assert_staff(p_actor uuid, p_min public.app_role) RETURNS public.app_role
          LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS 'SELECT p_min'`;
        await tx`CREATE OR REPLACE FUNCTION public._assert_store_access(p_actor uuid, p_store uuid) RETURNS void
          LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS 'SELECT NULL::void'`;
        till = (await addTill(otherBud, `Leak ${tag}`, main, tx)).drawer_id;
        moved = (await move(s.session, otherDrawer, bothBud, key("mv"), tx)).sales;
        throw back;
      })
      .catch((e) => {
        if (e !== back) throw e;
      });
    expect(till).toBeTruthy();
    expect(moved).toBe(2);
  });
});
