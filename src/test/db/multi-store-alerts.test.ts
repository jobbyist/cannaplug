import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  attempt,
  connect,
  failedWith,
  key,
  mkMember,
  mkProduct,
  mkUser,
  placeOrder,
  receive,
  rpc,
  uid,
  val,
  type Sql,
} from "./helpers";

/** Second store, part 2 (20261214002000) — real PostgreSQL: alerts, notices and the audit log are kept per store. */
describe.skipIf(!DB_URL)("multi-store alerts, notices and audit log (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let manager: string;
  let main: string;
  let store2: string;
  let s2Mgr: string;
  let s2Budtender: string;
  const tag = uid().slice(0, 8);
  const arr = (xs: string[]) => `{${xs.join(",")}}`;
  const sees = (user: string) =>
    asUser(
      sql,
      user,
      (tx) =>
        tx`SELECT source_key, store_id, title FROM public.team_notifications WHERE status = 'published'`,
    );

  beforeAll(async () => {
    sql = connect(10);
    admin = await mkUser(sql, "admin");
    manager = await mkUser(sql, "manager");
    main = await val(sql`SELECT id FROM public.stores WHERE code = 'main'`);
    const saved = await rpc(
      sql,
      "admin_store_save",
      admin,
      null,
      `s2-${tag}`,
      `Store Two ${tag}`,
      null,
      null,
      null,
      true,
      key("st"),
    );
    store2 = saved.id;
    s2Mgr = await mkUser(sql, "manager");
    s2Budtender = await mkUser(sql, "budtender");
    await rpc(sql, "admin_staff_store_set", admin, s2Mgr, arr([store2]), key("ss"));
    await rpc(sql, "admin_staff_store_set", admin, s2Budtender, arr([store2]), key("ss"));
  });
  afterAll(async () => {
    await sql.end();
  });

  it("an order at Store 2 raises 'orders to pack' for Store 2 only; Store 2 staff cannot read the main store's alert", async () => {
    const product = await mkProduct(sql);
    await receive(sql, manager, product, 20);
    await receive(sql, admin, product, 20, undefined, null, store2);
    const m = await mkMember(sql);
    await sql`UPDATE public.profiles SET signup_store_id = ${store2} WHERE id = ${m}`;
    const { orderId } = await placeOrder(sql, m, [{ product_id: product, quantity: 1 }]);
    await sql`UPDATE public.orders SET status = 'confirmed' WHERE id = ${orderId}`;
    const m1 = await mkMember(sql);
    const o1 = await placeOrder(sql, m1, [{ product_id: product, quantity: 1 }]);
    await sql`UPDATE public.orders SET status = 'confirmed' WHERE id = ${o1.orderId}`;
    await sql`SELECT public.team_alerts_refresh()`;

    const s2Alert = await val(
      sql`SELECT store_id FROM public.team_notifications WHERE source_key = ${`alert:orders-to-pack:s2-${tag}`}`,
    );
    expect(s2Alert).toBe(store2);
    const mainAlert = await val(
      sql`SELECT store_id FROM public.team_notifications WHERE source_key = 'alert:orders-to-pack'`,
    );
    expect(mainAlert).toBe(main);

    const s2Sees = (await sees(s2Mgr)).map((r) => r["source_key"]);
    expect(s2Sees).toContain(`alert:orders-to-pack:s2-${tag}`);
    expect(s2Sees).not.toContain("alert:orders-to-pack");
    const adminSees = (await sees(admin)).map((r) => r["source_key"]);
    expect(adminSees).toEqual(
      expect.arrayContaining(["alert:orders-to-pack", `alert:orders-to-pack:s2-${tag}`]),
    );
  });

  it("attention counts are limited to the store asked for, and refused for a store the staff member does not work at", async () => {
    const own = await rpc(sql, "admin_attention_counts", s2Budtender, null);
    const s2 = await rpc(sql, "admin_attention_counts", admin, store2);
    expect(own.orders_to_pack).toBe(s2.orders_to_pack);
    expect(own.orders_to_pack).toBeGreaterThanOrEqual(1);
    const main1 = await rpc(sql, "admin_attention_counts", admin, main);
    expect(main1.orders_to_pack).toBeGreaterThanOrEqual(1);
    const bad = await attempt(rpc(sql, "admin_attention_counts", s2Budtender, main));
    expect(failedWith(bad, "forbidden")).toBe(true);
  });

  it("alert titles name the store once more than one store is open", async () => {
    const t = await val(
      sql`SELECT title FROM public.team_notifications WHERE source_key = 'alert:orders-to-pack'`,
    );
    expect(t).toContain("·");
  });

  it("a shop-wide notice (no store) is read by every store; a store notice only by that store's staff", async () => {
    const [n] =
      await sql`INSERT INTO public.team_notifications (title, body, kind, min_role, status, published_at, store_id)
      VALUES (${`Only Store Two ${tag}`}, 'x', 'update', 'budtender', 'published', now(), ${store2}) RETURNING id`;
    const [g] =
      await sql`INSERT INTO public.team_notifications (title, body, kind, min_role, status, published_at)
      VALUES (${`Everyone ${tag}`}, 'x', 'update', 'budtender', 'published', now()) RETURNING id`;
    const mainStaff = await mkUser(sql, "budtender");
    const mainSees = (await sees(mainStaff)).map((r) => r["title"]);
    expect(mainSees).toContain(`Everyone ${tag}`);
    expect(mainSees).not.toContain(`Only Store Two ${tag}`);
    expect((await sees(s2Budtender)).map((r) => r["title"])).toEqual(
      expect.arrayContaining([`Only Store Two ${tag}`, `Everyone ${tag}`]),
    );
    expect(n && g).toBeTruthy();
  });

  it("audit events are tagged with their store: an order's store, a named store, or a single-store actor's store", async () => {
    const o = await val(sql`SELECT id FROM public.orders WHERE store_id = ${store2} LIMIT 1`);
    await sql`SELECT public._audit(${s2Mgr}, ${`t_order_${tag}`}, 'order', ${o}, '{}'::jsonb)`;
    await sql`SELECT public._audit(${admin}, ${`t_named_${tag}`}, 'misc', NULL, ${sql.json({ store_id: main })})`;
    await sql`SELECT public._audit(${s2Budtender}, ${`t_actor_${tag}`}, 'misc', NULL, '{}'::jsonb)`;
    await sql`SELECT public._audit(${admin}, ${`t_admin_${tag}`}, 'misc', NULL, '{}'::jsonb)`;
    const at = (a: string) => val(sql`SELECT store_id FROM public.audit_log WHERE action = ${a}`);
    expect(await at(`t_order_${tag}`)).toBe(store2);
    expect(await at(`t_named_${tag}`)).toBe(main);
    expect(await at(`t_actor_${tag}`)).toBe(store2);
    expect(await at(`t_admin_${tag}`)).toBeNull();
  });

  it("mutation check: without the store filter in the notices policy, Store 2 staff would read the main store's alerts", async () => {
    await sql`DROP POLICY "staff read team notifications" ON public.team_notifications`;
    await sql`CREATE POLICY "staff read team notifications" ON public.team_notifications FOR SELECT TO authenticated USING (true)`;
    const leaked = (await sees(s2Mgr)).map((r) => r["source_key"]);
    expect(leaked).toContain("alert:orders-to-pack"); // the leak the real policy prevents
    await sql`DROP POLICY "staff read team notifications" ON public.team_notifications`;
    await sql`CREATE POLICY "staff read team notifications" ON public.team_notifications FOR SELECT TO authenticated
      USING (((status = 'published' AND (SELECT public.has_at_least_role(min_role::public.app_role)))
        OR (min_role <> 'admin' AND (SELECT public.has_at_least_role('manager'::public.app_role)))
        OR (SELECT public.has_at_least_role('admin'::public.app_role)))
        AND (store_id IS NULL OR store_id = ANY ((SELECT public._my_store_ids())::uuid[])))`;
    expect((await sees(s2Mgr)).map((r) => r["source_key"])).not.toContain("alert:orders-to-pack");
  });
});
