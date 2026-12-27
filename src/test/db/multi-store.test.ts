import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asAnon,
  asUser,
  attempt,
  cash,
  connect,
  failedWith,
  key,
  mkMember,
  mkProduct,
  mkUser,
  placeOrder,
  receive,
  rpc,
  sell,
  uid,
  val,
  type Sql,
} from "./helpers";

/** Second store (20261214001000) — real PostgreSQL. Each store's staff see only their own store's members, orders and tills. */
describe.skipIf(!DB_URL)("multi-store (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let main: string;
  let store2: string;
  let mainStaff: string;
  let store2Staff: string;
  let store2Manager: string;
  let mainMember: string;
  let store2Member: string;
  const tag = uid().slice(0, 8);

  const ids = (r: { rows: { id: string }[] }) => r.rows.map((x) => x.id);
  /** A uuid[] literal (the rpc helper sends arrays as JSON). */
  const arr = (xs: string[]) => `{${xs.join(",")}}`;
  const customers = (actor: string, store: string | null = null, search: string | null = tag) =>
    rpc(sql, "admin_customers_page", actor, search, 100, 0, store);

  async function mkStoreMember(storeId: string, name: string): Promise<string> {
    const id = await mkMember(sql);
    await sql`UPDATE public.profiles SET signup_store_id = ${storeId}, full_name = ${name} WHERE id = ${id}`;
    return id;
  }

  beforeAll(async () => {
    sql = connect(10);
    admin = await mkUser(sql, "admin");
    main = await val(sql`SELECT id FROM public.stores WHERE code = 'main'`);
    const saved = await rpc(
      sql,
      "admin_store_save",
      admin,
      null,
      `s2-${tag}`,
      "Store Two",
      "1 Test Rd",
      null,
      "9-5",
      true,
      key("st"),
    );
    store2 = saved.id;
    mainStaff = await mkUser(sql, "budtender");
    store2Staff = await mkUser(sql, "budtender");
    store2Manager = await mkUser(sql, "manager");
    await rpc(sql, "admin_staff_store_set", admin, store2Staff, arr([store2]), key("ss"));
    await rpc(sql, "admin_staff_store_set", admin, store2Manager, arr([store2]), key("ss"));
    mainMember = await mkStoreMember(main, `Main Member ${tag}`);
    store2Member = await mkStoreMember(store2, `Store2 Member ${tag}`);
  });
  afterAll(async () => {
    await sql.end();
  });

  it("seeds the original store as default and every existing profile belongs to a store", async () => {
    expect(await val(sql`SELECT count(*)::int FROM public.stores WHERE is_default`)).toBe(1);
    expect(
      await val(sql`SELECT count(*)::int FROM public.profiles WHERE signup_store_id IS NULL`),
    ).toBe(0);
    expect(await val(sql`SELECT count(*)::int FROM public.orders WHERE store_id IS NULL`)).toBe(0);
  });

  it("a new member joins the store named in the signup metadata, or the default when it is unknown or inactive", async () => {
    const mk = async (code: string | null) => {
      const id = uid();
      const meta = code === null ? {} : { signup_store: code };
      await sql`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (${id}, ${`m-${id}@test.local`}, ${sql.json(meta)})`;
      return val<string>(sql`SELECT signup_store_id FROM public.profiles WHERE id = ${id}`);
    };
    expect(await mk(`s2-${tag}`)).toBe(store2);
    expect(await mk("main")).toBe(main);
    expect(await mk(null)).toBe(main);
    expect(await mk("no-such-store")).toBe(main);
    await rpc(
      sql,
      "admin_store_save",
      admin,
      store2,
      `s2-${tag}`,
      "Store Two",
      "1 Test Rd",
      null,
      "9-5",
      false,
      key("st"),
    );
    expect(await mk(`s2-${tag}`)).toBe(main);
    await rpc(
      sql,
      "admin_store_save",
      admin,
      store2,
      `s2-${tag}`,
      "Store Two",
      "1 Test Rd",
      null,
      "9-5",
      true,
      key("st"),
    );
  });

  it("each store's staff see only their own store's members; admins see both and can filter", async () => {
    expect(ids(await customers(store2Staff))).toEqual([store2Member]);
    expect(ids(await customers(mainStaff))).toEqual([mainMember]);
    expect(ids(await customers(admin)).sort()).toEqual([mainMember, store2Member].sort());
    expect(ids(await customers(admin, store2))).toEqual([store2Member]);
    const row = (await customers(admin, store2)).rows[0];
    expect(row.store_id).toBe(store2);
  });

  it("staff cannot ask for a store they do not work at, and a customer cannot list members at all", async () => {
    expect(failedWith(await attempt(customers(store2Staff, main)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(customers(mainStaff, store2)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(customers(mainMember)), "forbidden")).toBe(true);
  });

  it("the search box, overview and orders are limited to the staff member's store", async () => {
    const product = await mkProduct(sql, 80);
    await receive(sql, admin, product, 20);
    await receive(sql, admin, product, 20, undefined, null, store2);
    const o1 = await placeOrder(sql, mainMember, [{ product_id: product, quantity: 1 }]);
    const o2 = await placeOrder(sql, store2Member, [{ product_id: product, quantity: 1 }]);
    expect(await val(sql`SELECT store_id FROM public.orders WHERE id = ${o1.orderId}`)).toBe(main);
    expect(await val(sql`SELECT store_id FROM public.orders WHERE id = ${o2.orderId}`)).toBe(
      store2,
    );

    const found = await rpc(sql, "admin_search", store2Staff, tag, 20);
    expect(found.customers.map((c: { id: string }) => c.id)).toEqual([store2Member]);
    const num = (id: string) =>
      val<string>(sql`SELECT order_number FROM public.orders WHERE id = ${id}`);
    expect(
      (await rpc(sql, "admin_search", store2Staff, await num(o1.orderId), 20)).orders,
    ).toHaveLength(0);
    expect(
      (await rpc(sql, "admin_search", store2Staff, await num(o2.orderId), 20)).orders,
    ).toHaveLength(1);

    const a = await rpc(sql, "admin_overview", store2Staff, null);
    const all = await rpc(sql, "admin_overview", admin, null);
    expect(Number(a.counts.online_orders)).toBeLessThan(Number(all.counts.online_orders));
    expect(Number(a.counts.customers)).toBe(
      await val(sql`SELECT count(*)::int FROM public.profiles p JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'customer'
                    WHERE p.signup_store_id = ${store2}`),
    );
    expect(
      failedWith(await attempt(rpc(sql, "admin_overview", store2Staff, main)), "forbidden"),
    ).toBe(true);
  });

  it("a member can pick the collection store only while the order awaits payment, and only an active store", async () => {
    const product = await mkProduct(sql, 60);
    await receive(sql, admin, product, 10);
    const o = await placeOrder(sql, mainMember, [{ product_id: product, quantity: 1 }]);
    // The stock is already held at the order's store, so the store cannot move.
    expect(
      failedWith(
        await attempt(
          rpc(sql, "order_set_collection_store", mainMember, o.orderId, store2, key("cs")),
        ),
        "invalid_state",
      ),
    ).toBe(true);
    await rpc(sql, "order_set_collection_store", mainMember, o.orderId, main, key("cs"));
    expect(await val(sql`SELECT store_id FROM public.orders WHERE id = ${o.orderId}`)).toBe(main);
    // Someone else's order is not found.
    expect(
      failedWith(
        await attempt(
          rpc(sql, "order_set_collection_store", store2Member, o.orderId, main, key("cs")),
        ),
        "order_not_found",
      ),
    ).toBe(true);
    // An unknown or inactive store is refused.
    expect(
      failedWith(
        await attempt(
          rpc(sql, "order_set_collection_store", mainMember, o.orderId, uid(), key("cs")),
        ),
        "store_unavailable",
      ),
    ).toBe(true);
    // Once the order is no longer awaiting payment the store is fixed.
    await sql`UPDATE public.orders SET status = 'cancelled' WHERE id = ${o.orderId}`;
    expect(
      failedWith(
        await attempt(
          rpc(sql, "order_set_collection_store", mainMember, o.orderId, main, key("cs")),
        ),
        "invalid_state",
      ),
    ).toBe(true);
  });

  it("a till belongs to one store: staff open only their own store's drawers", async () => {
    const drawer = await rpc(
      sql,
      "pos_upsert_drawer",
      admin,
      null,
      `T2 ${tag}`,
      "Store 2",
      true,
      store2,
    );
    expect(
      await val(sql`SELECT store_id FROM public.cash_drawers WHERE id = ${drawer.drawer_id}`),
    ).toBe(store2);
    // A manager at store 2 cannot edit or create a till at the main store; an admin must say which store a new till is for.
    expect(
      failedWith(
        await attempt(
          rpc(sql, "pos_upsert_drawer", store2Manager, null, `X ${tag}`, "x", true, main),
        ),
        "forbidden",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(rpc(sql, "pos_upsert_drawer", admin, null, `Y ${tag}`, "y", true)),
        "invalid_input",
      ),
    ).toBe(true);
    const mainDrawer = (
      await rpc(sql, "pos_upsert_drawer", admin, null, `M ${tag}`, "Main", true, main)
    ).drawer_id;
    expect(
      failedWith(
        await attempt(
          rpc(sql, "pos_upsert_drawer", store2Manager, mainDrawer, "Renamed", "x", true),
        ),
        "forbidden",
      ),
    ).toBe(true);
    const own = await rpc(
      sql,
      "pos_upsert_drawer",
      store2Manager,
      null,
      `Own ${tag}`,
      "mine",
      true,
    );
    expect(
      await val(sql`SELECT store_id FROM public.cash_drawers WHERE id = ${own.drawer_id}`),
    ).toBe(store2);
    expect(
      failedWith(
        await attempt(rpc(sql, "pos_open_session", mainStaff, drawer.drawer_id, 100, key("op"))),
        "forbidden",
      ),
    ).toBe(true);
    const s = await rpc(sql, "pos_open_session", store2Staff, drawer.drawer_id, 100, key("op"));
    expect(s.session_id).toBeTruthy();
    // A sale at that till is tagged with the till's store.
    const product = await mkProduct(sql, 25);
    await receive(sql, admin, product, 5, undefined, null, store2);
    const made = await sell(
      sql,
      store2Staff,
      s.session_id,
      [{ product_id: product, quantity: 1 }],
      [cash(25)],
    );
    expect(await val(sql`SELECT store_id FROM public.pos_sales WHERE id = ${made.sale_id}`)).toBe(
      store2,
    );
  });

  it("only admins manage stores and staff access; staff access needs a real store and a staff role", async () => {
    expect(
      failedWith(
        await attempt(
          rpc(
            sql,
            "admin_store_save",
            store2Manager,
            null,
            "x-store",
            "X Store",
            null,
            null,
            null,
            true,
            key("st"),
          ),
        ),
        "forbidden",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(
          rpc(sql, "admin_staff_store_set", store2Manager, mainStaff, arr([main]), key("ss")),
        ),
        "forbidden",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(rpc(sql, "admin_staff_store_set", admin, mainMember, arr([main]), key("ss"))),
        "invalid_input",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(rpc(sql, "admin_staff_store_set", admin, mainStaff, arr([]), key("ss"))),
        "invalid_input",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(rpc(sql, "admin_staff_store_set", admin, mainStaff, arr([uid()]), key("ss"))),
        "store_not_found",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(
          rpc(
            sql,
            "admin_store_save",
            admin,
            null,
            `s2-${tag}`,
            "Dupe",
            null,
            null,
            null,
            true,
            key("st"),
          ),
        ),
        "store_code_taken",
      ),
    ).toBe(true);
    // Admin moves a member; staff accounts cannot be given a signup store.
    await rpc(
      sql,
      "admin_set_customer_store",
      admin,
      mainMember,
      store2,
      "wrong branch at signup",
      key("mv"),
    );
    expect(ids(await customers(store2Staff)).sort()).toEqual([mainMember, store2Member].sort());
    await rpc(sql, "admin_set_customer_store", admin, mainMember, main, "moved back", key("mv"));
    expect(
      failedWith(
        await attempt(
          rpc(sql, "admin_set_customer_store", admin, mainStaff, main, "no", key("mv")),
        ),
        "invalid_input",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(
          rpc(sql, "admin_set_customer_store", store2Manager, mainMember, main, "nope", key("mv")),
        ),
        "forbidden",
      ),
    ).toBe(true);
  });

  it("a new budtender or manager starts at the default store; admins see every store", async () => {
    const fresh = await mkUser(sql, "manager");
    expect(await rpc(sql, "staff_store_ids", fresh)).toEqual([main]);
    const adminStores = await rpc<string[]>(sql, "staff_store_ids", admin);
    expect(adminStores).toEqual(expect.arrayContaining([main, store2]));
    expect(await rpc(sql, "staff_store_ids", mainMember)).toEqual([]);
  });

  it("browsers cannot call the store functions, write stores, or read staff access; anyone can list active stores", async () => {
    for (const fn of [
      "admin_store_save",
      "admin_staff_store_set",
      "staff_store_ids",
      "admin_customers_page",
    ]) {
      const row = await val(sql`
        SELECT has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE')
        FROM pg_proc p WHERE p.proname = ${fn} AND p.pronamespace = 'public'::regnamespace LIMIT 1`);
      expect(row, `${fn} must be service-role only`).toBe(false);
    }
    const write = await attempt(
      asUser(sql, mainStaff, (tx) => tx`UPDATE public.stores SET name = 'Hacked'`),
    );
    expect(write.ok).toBe(false);
    const access = await attempt(
      asUser(sql, mainStaff, (tx) => tx`SELECT * FROM public.staff_store_access`),
    );
    expect(access.ok).toBe(false);
    const moveSelf = await attempt(
      asUser(
        sql,
        mainMember,
        (tx) => tx`UPDATE public.profiles SET signup_store_id = ${store2} WHERE id = ${mainMember}`,
      ),
    );
    expect(moveSelf.ok).toBe(false);
    const listed = await asAnon(sql, (tx) => tx`SELECT code FROM public.stores`);
    expect(listed.map((r) => r["code"])).toContain("main");
    await sql`UPDATE public.stores SET is_active = false WHERE id = ${store2}`;
    const hidden = await asAnon(
      sql,
      (tx) => tx`SELECT code FROM public.stores WHERE id = ${store2}`,
    );
    expect(hidden).toHaveLength(0);
    await sql`UPDATE public.stores SET is_active = true WHERE id = ${store2}`;
  });

  /** Runs `fn` against a copy of `signature` rewritten with `from` -> `to`, then rolls everything back. */
  async function withMutation(
    signature: string,
    from: string,
    to: string,
    fn: (tx: Sql) => Promise<void>,
  ) {
    class Undo extends Error {}
    await sql
      .begin(async (tx) => {
        const [def] = await tx`SELECT pg_get_functiondef(${signature}::regprocedure) AS d`;
        const broken = String(def!["d"]).replace(from, to);
        expect(broken).not.toBe(def!["d"]);
        await tx.unsafe(broken);
        await fn(tx as unknown as Sql);
        throw new Undo();
      })
      .catch((e) => {
        if (!(e instanceof Undo)) throw e;
      });
  }

  it("a customer's order count and spend show only orders from the stores the viewer can see", async () => {
    const product = await mkProduct(sql, 40);
    await receive(sql, admin, product, 5);
    await receive(sql, admin, product, 5, undefined, null, store2);
    const atMain = await placeOrder(
      sql,
      store2Member,
      [{ product_id: product, quantity: 1 }],
      main,
    );
    const atStore2 = await placeOrder(
      sql,
      store2Member,
      [{ product_id: product, quantity: 1 }],
      store2,
    );
    for (const id of [atMain.orderId, atStore2.orderId]) {
      await sql`UPDATE public.orders SET status = 'completed' WHERE id = ${id}`;
    }
    const row = (r: { rows: { id: string; order_count: number; spend_rand: number }[] }) =>
      r.rows.find((x) => x.id === store2Member);
    // Store 2 staff and an admin looking at Store 2 count only the Store 2 order; an admin looking at every store counts both.
    expect(Number(row(await customers(store2Staff))?.order_count)).toBe(1);
    expect(Number(row(await customers(admin, store2))?.order_count)).toBe(1);
    expect(Number(row(await customers(admin))?.order_count)).toBe(2);
    expect(Number(row(await customers(store2Staff))?.spend_rand)).toBe(40);
  });

  it("till purchases count too, after refunds and voids, and only at the stores the viewer can see", async () => {
    const buyer = await mkUser(sql, "customer");
    await sql`UPDATE public.profiles SET signup_store_id = ${store2}, full_name = ${`${tag} buyer`} WHERE id = ${buyer}`;
    const product = await mkProduct(sql, 30);
    await receive(sql, admin, product, 20);
    await receive(sql, admin, product, 20, undefined, null, store2);
    const till = async (store: string) => {
      const d = (
        await rpc(
          sql,
          "pos_upsert_drawer",
          admin,
          null,
          `Spend ${uid().slice(0, 8)}`,
          null,
          true,
          store,
        )
      ).drawer_id;
      return (await rpc(sql, "pos_open_session", admin, d, 500, key("open"))).session_id as string;
    };
    const buy = async (session: string, quantity: number) =>
      (
        await sell(
          sql,
          admin,
          session,
          [{ product_id: product, quantity }],
          [cash(30 * quantity)],
          { customer: buyer },
        )
      ).sale_id as string;
    const seen = async (actor: string, store: string | null = null) => {
      const r = await rpc(sql, "admin_customers_page", actor, `${tag} buyer`, 10, 0, store);
      return [Number(r.rows[0].order_count), Number(r.rows[0].spend_rand)];
    };
    const at2 = await till(store2);
    await buy(at2, 3);
    const voided = await buy(at2, 1);
    await rpc(sql, "pos_void_sale", admin, voided, "typed twice", key("void"));
    const partly = await buy(at2, 2);
    const item = await val(sql`SELECT id FROM public.pos_sale_items WHERE sale_id = ${partly}`);
    await rpc(
      sql,
      "pos_refund_sale",
      admin,
      partly,
      at2,
      [{ sale_item_id: item, quantity: 1 }],
      [cash(30)],
      "Changed mind",
      true,
      key("rf"),
    );
    expect(await seen(store2Staff)).toEqual([2, 120]);
    await rpc(sql, "pos_close_session", admin, at2, 620, null, key("close"));
    const atMain = await till(main);
    await buy(atMain, 1);
    expect(await seen(store2Staff)).toEqual([2, 120]);
    expect(await seen(admin)).toEqual([3, 150]);
    await rpc(sql, "pos_close_session", admin, atMain, 530, null, key("close"));
    // Mutation check: without the store rule, Store 2 staff would see what was spent at the main store.
    await withMutation(
      "public.admin_customers_page(uuid,text,integer,integer,uuid)",
      "AND s.store_id = ANY (v_stores)",
      "AND true",
      async (tx) => {
        const r = await rpc(tx, "admin_customers_page", store2Staff, `${tag} buyer`, 10, 0, null);
        expect(Number(r.rows[0].spend_rand)).toBe(150);
      },
    );
  });

  it("mutation check: without the store filter the customer list would leak the other store's members", async () => {
    await withMutation(
      "public.admin_customers_page(uuid,text,integer,integer,uuid)",
      "AND p.signup_store_id = ANY (v_stores)",
      "AND true",
      async (tx) => {
        const r = await rpc(tx, "admin_customers_page", store2Staff, tag, 100, 0, null);
        expect(ids(r)).toContain(mainMember);
      },
    );
  });

  it("mutation check: without the access check a budtender could open another store's till", async () => {
    const drawer = await rpc(
      sql,
      "pos_upsert_drawer",
      admin,
      null,
      `T3 ${tag}`,
      "Store 2",
      true,
      store2,
    );
    await withMutation(
      "public.pos_open_session(uuid,uuid,numeric,text)",
      "PERFORM public._assert_store_access(p_actor, v_drawer.store_id);",
      "",
      async (tx) => {
        const s = await rpc(tx, "pos_open_session", mainStaff, drawer.drawer_id, 50, key("op"));
        expect(s.session_id).toBeTruthy();
      },
    );
  });

  it("mutation check: without the store resolver any staff member could name any store", async () => {
    await withMutation(
      "public._resolve_stores(uuid,uuid)",
      "IF NOT (p_store = ANY (v_all)) THEN",
      "IF false THEN",
      async (tx) => {
        const r = await rpc(tx, "admin_customers_page", store2Staff, tag, 100, 0, main);
        expect(ids(r)).toContain(mainMember);
      },
    );
  });
});
