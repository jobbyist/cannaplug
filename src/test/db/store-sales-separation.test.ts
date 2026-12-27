import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  attempt,
  cash,
  connect,
  key,
  mkMember,
  mkProduct,
  mkSession,
  mkUser,
  payOrder,
  placeOrder,
  receive,
  rpc,
  sell,
  uid,
  val,
  type Sql,
} from "./helpers";

/**
 * 20261227001000: each store's sales are its own. One R100 sale at the original store and one R60 sale at a second
 * store, on the same quiet historic day; every reader sees only the stores they work at.
 */
describe.skipIf(!DB_URL)("store sales separation (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let main: string;
  let store2: string;
  let mainManager: string;
  let store2Manager: string;
  let store2Cashier: string;
  let mainSale: string;
  let store2Sale: string;
  let mainSession: string;
  let mainOrder: string;
  const tag = uid().slice(0, 8);
  const DAY = new Date(Date.UTC(1970, 0, 1) + Math.floor(Math.random() * 3600) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const report = (actor: string, store: string | null = null, tx: Sql = sql) =>
    rpc(tx, "sales_report", actor, DAY, DAY, store);

  beforeAll(async () => {
    sql = connect(10);
    admin = await mkUser(sql, "admin");
    main = await val(sql`SELECT public._default_store_id()`);
    store2 = (
      await rpc(
        sql,
        "admin_store_save",
        admin,
        null,
        `sep-${tag}`,
        `Separate ${tag}`,
        "1 Test Rd",
        null,
        "9-5",
        true,
        key("st"),
      )
    ).id;
    mainManager = await mkUser(sql, "manager");
    const mainCashier = await mkUser(sql, "budtender");
    store2Manager = await mkUser(sql, "manager");
    store2Cashier = await mkUser(sql, "budtender");
    for (const u of [store2Manager, store2Cashier])
      await rpc(sql, "admin_staff_store_set", admin, u, `{${store2}}`, key("ss"));

    const product = await mkProduct(sql, 100);
    const product2 = await mkProduct(sql, 60);
    await receive(sql, mainManager, product, 20);
    mainSession = (await mkSession(sql, mainManager, mainCashier)).sessionId;
    mainSale = (
      await sell(sql, mainCashier, mainSession, [{ product_id: product, quantity: 1 }], [cash(100)])
    ).sale_id;

    // The second store's own till and stock.
    const [drawer] =
      await sql`INSERT INTO public.cash_drawers (name, location, store_id) VALUES (${`T2 ${tag}`}, 'x', ${store2}) RETURNING id`;
    const session2 = (
      await rpc(sql, "pos_open_session", store2Cashier, drawer!["id"], 200, key("open"))
    ).session_id;
    await receive(sql, store2Manager, product2, 20, `S2-${tag}`, null, store2);
    store2Sale = (
      await sell(sql, store2Cashier, session2, [{ product_id: product2, quantity: 1 }], [cash(60)])
    ).sale_id;

    const member = await mkMember(sql);
    const order = await placeOrder(sql, member, [{ product_id: product, quantity: 1 }]);
    mainOrder = order.orderId;
    await payOrder(sql, mainOrder);
    const at = `${DAY} 10:30:00+02`;
    await sql.begin(async (tx) => {
      await tx`SET LOCAL session_replication_role = replica`;
      await tx`UPDATE public.pos_sales SET created_at = ${at} WHERE id IN ${tx([mainSale, store2Sale])}`;
      await tx`UPDATE public.orders SET created_at = ${at}, store_id = ${main} WHERE id = ${mainOrder}`;
    });
  });
  afterAll(async () => {
    await sql.end();
  });

  it("each store's staff see only their own store's sales, in every part of the report", async () => {
    const two = await report(store2Manager);
    expect(two.pos.count).toBe(1);
    expect(two.pos.net).toBe(60);
    expect(two.online.count).toBe(0);
    expect(two.total).toBe(60);
    expect(two.stores).toEqual([`Separate ${tag}`]);
    expect(two.daily).toEqual([{ day: DAY, pos: 60, online: 0 }]);
    expect(two.hourly.find((h: { hour: number }) => h.hour === 10)).toMatchObject({
      pos: 60,
      online: 0,
      count: 1,
    });
    expect(two.pos_tenders).toEqual({ cash: 60 });
    expect(two.online_methods).toEqual({});
    expect(two.products).toHaveLength(1);
    expect(two.cashiers).toHaveLength(1);
    expect(two.recent).toHaveLength(1);

    const one = await report(mainManager);
    expect(one.pos.net).toBe(100);
    expect(one.online.count).toBe(1);
    expect(one.recent).toHaveLength(2);
  });

  it("an admin sees one store when they pick it, and both when they do not", async () => {
    expect((await report(admin, store2)).total).toBe(60);
    expect((await report(admin, main)).pos.net).toBe(100);
    expect((await report(admin)).pos.net).toBe(160);
  });

  it("nobody can ask for a store they do not work at", async () => {
    expect((await attempt(report(store2Manager, main))).ok).toBe(false);
    expect(
      (await attempt(rpc(sql, "sales_report_email", store2Manager, DAY, key("em"), main))).ok,
    ).toBe(false);
  });

  it("a refund and its till session stay in the store that made the sale", async () => {
    const [s] = await sql`SELECT session_id FROM public.pos_sales WHERE id = ${store2Sale}`;
    const [line] = await sql`SELECT id FROM public.pos_sale_items WHERE sale_id = ${store2Sale}`;
    const items = [{ sale_item_id: line!["id"], quantity: 1 }];
    const pay = [{ method: "cash", amount: "60" }];
    const refund = (actor: string) =>
      rpc(
        sql,
        "pos_refund_sale",
        actor,
        store2Sale,
        s!["session_id"],
        items,
        pay,
        "returned",
        false,
        key("rf"),
      );
    // The other store's manager cannot refund or void it.
    expect((await attempt(refund(mainManager))).ok).toBe(false);
    expect(
      (await attempt(rpc(sql, "pos_void_sale", mainManager, store2Sale, "wrong store", key("v"))))
        .ok,
    ).toBe(false);
    await refund(store2Manager);
    await sql.begin(async (tx) => {
      await tx`SET LOCAL session_replication_role = replica`;
      await tx`UPDATE public.pos_refunds SET created_at = ${`${DAY} 11:00:00+02`} WHERE sale_id = ${store2Sale}`;
    });
    expect((await report(store2Manager)).pos.refunds).toBe(60);
    expect((await report(mainManager)).pos.refunds).toBe(0);
  });

  it("the browser can read only the person's own stores; members still read their own orders", async () => {
    const read = async (actor: string, q: (tx: Sql) => Promise<unknown>) =>
      ((await asUser(sql, actor, q as never)) as unknown as unknown[]).length;
    const count = (actor: string, id: string) =>
      read(actor, (tx) => tx`SELECT id FROM public.pos_sales WHERE id = ${id}`);
    expect(await count(store2Cashier, store2Sale)).toBe(1);
    expect(await count(store2Cashier, mainSale)).toBe(0);
    expect(await count(admin, mainSale)).toBe(1);
    for (const actor of [store2Cashier, store2Manager]) {
      expect(
        await read(actor, (tx) => tx`SELECT id FROM public.orders WHERE id = ${mainOrder}`),
      ).toBe(0);
      expect(
        await read(
          actor,
          (tx) => tx`SELECT id FROM public.order_items WHERE order_id = ${mainOrder}`,
        ),
      ).toBe(0);
      expect(
        await read(
          actor,
          (tx) => tx`SELECT id FROM public.pos_sale_items WHERE sale_id = ${mainSale}`,
        ),
      ).toBe(0);
      expect(
        await read(actor, (tx) => tx`SELECT id FROM public.pos_sessions WHERE id = ${mainSession}`),
      ).toBe(0);
    }
    const owner = await val(sql`SELECT user_id FROM public.orders WHERE id = ${mainOrder}`);
    expect(
      await read(owner, (tx) => tx`SELECT id FROM public.orders WHERE id = ${mainOrder}`),
    ).toBe(1);
  });

  it("refund lines, payouts, payment events and order history follow the store too", async () => {
    await sql`INSERT INTO public.payment_events (provider, provider_event_id, order_id, amount, outcome)
              VALUES ('manual', ${`sep-${tag}`}, ${mainOrder}, 100, 'test')`;
    const seen = async (actor: string) => {
      const rows = (await asUser(
        sql,
        actor,
        ((tx: Sql) => tx`SELECT
        (SELECT count(*)::int FROM public.pos_refund_items) AS raw_lines,
        (SELECT count(*)::int FROM public.pos_refund_payouts) AS payouts,
        (SELECT count(*)::int FROM public.payment_events WHERE order_id = ${mainOrder}) AS events,
        (SELECT count(*)::int FROM public.order_status_history WHERE order_id = ${mainOrder}) AS history,
        (SELECT count(*)::int FROM public.stock_reservations WHERE order_id = ${mainOrder}) AS holds`) as never,
      )) as unknown;
      return (rows as Record<string, number>[])[0]!;
    };
    // The second store has exactly the one refund made above, and nothing from the main store's order.
    expect(await seen(store2Manager)).toMatchObject({
      raw_lines: 1,
      payouts: 1,
      events: 0,
      history: 0,
      holds: 0,
    });
    const boss = await seen(admin);
    expect(boss["events"]).toBeGreaterThan(0);
    expect(boss["history"]).toBeGreaterThan(0);
    expect(boss["raw_lines"]).toBeGreaterThanOrEqual(1);
  });

  it("the daily email is one per store, to the people who work there", async () => {
    await rpc(sql, "sales_daily_report_enqueue", DAY);
    const mails = async (who: string) =>
      (
        await sql`SELECT data->>'store' AS store, (data->>'total')::numeric::int AS total
                  FROM public.notification_events WHERE recipient_user_id = ${who}
                  AND template = 'staff_daily_sales' AND dedupe_key LIKE ${`daily_sales:${DAY}:%`}`
      ).map((r) => r["store"]);
    expect(await mails(store2Manager)).toEqual([`Separate ${tag}`]);
    expect(await mails(mainManager)).not.toContain(`Separate ${tag}`);
    expect(await mails(admin)).toContain(`Separate ${tag}`);
    expect((await mails(admin)).length).toBeGreaterThanOrEqual(2);
  });

  it("mutation check: without the store rule the report and the browser read would leak the other store", async () => {
    const back = Symbol("rollback");
    let leakedReport = 0;
    let leakedRows = 0;
    await sql
      .begin(async (t) => {
        const tx = t as unknown as Sql;
        await tx`CREATE OR REPLACE FUNCTION public._resolve_stores(p_actor uuid, p_store uuid) RETURNS uuid[]
          LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS 'SELECT array_agg(id) FROM public.stores'`;
        leakedReport = (await report(store2Manager, null, tx)).pos.count;
        await tx`ALTER POLICY "staff read pos sales" ON public.pos_sales USING (true)`;
        await tx`SELECT set_config('request.jwt.claim.sub', ${store2Cashier}, true)`;
        await tx`SET LOCAL ROLE authenticated`;
        leakedRows = (await tx`SELECT id FROM public.pos_sales WHERE id = ${mainSale}`).length;
        throw back;
      })
      .catch((e) => {
        if (e !== back) throw e;
      });
    expect(leakedReport).toBe(2);
    expect(leakedRows).toBe(1);
  });
});
