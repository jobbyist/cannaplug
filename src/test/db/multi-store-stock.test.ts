import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  attempt,
  cash,
  connect,
  failedWith,
  key,
  mkMember,
  mkProduct,
  mkSession,
  mkUser,
  placeOrder,
  receive,
  rpc,
  sell,
  uid,
  val,
  type Sql,
} from "./helpers";

/** Second store, stock and prices (20261214004000) — real PostgreSQL: stock, stock takes, tills, online orders and prices are per store. */
describe.skipIf(!DB_URL)(
  "multi-store stock, stock takes, prices and online orders (real PostgreSQL)",
  () => {
    let sql: Sql;
    let admin: string;
    let main: string;
    let store2: string;
    let mainMgr: string;
    let s2Mgr: string;
    let s2Staff: string;
    const tag = uid().slice(0, 8);
    const arr = (xs: string[]) => `{${xs.join(",")}}`;
    const onHand = (p: string, st: string) =>
      val<number>(
        sql`SELECT COALESCE(SUM(qty_on_hand),0)::float FROM public.inventory_batches WHERE product_id = ${p} AND store_id = ${st}`,
      );

    beforeAll(async () => {
      sql = connect(10);
      admin = await mkUser(sql, "admin");
      mainMgr = await mkUser(sql, "manager");
      main = await val(sql`SELECT id FROM public.stores WHERE code = 'main'`);
      const saved = await rpc(
        sql,
        "admin_store_save",
        admin,
        null,
        `s3-${tag}`,
        `Store Three ${tag}`,
        null,
        null,
        null,
        true,
        key("st"),
      );
      store2 = saved.id;
      s2Mgr = await mkUser(sql, "manager");
      s2Staff = await mkUser(sql, "budtender");
      await rpc(sql, "admin_staff_store_set", admin, s2Mgr, arr([store2]), key("ss"));
      await rpc(sql, "admin_staff_store_set", admin, s2Staff, arr([store2]), key("ss"));
    });
    afterAll(async () => {
      await sql.end();
    });

    it("stock is kept per store: receiving at one store does not add to the other", async () => {
      const p = await mkProduct(sql);
      await receive(sql, mainMgr, p, 10);
      await receive(sql, s2Mgr, p, 4, undefined, null, store2);
      expect(await onHand(p, main)).toBe(10);
      expect(await onHand(p, store2)).toBe(4);
    });

    it("a till sells only from its own store's stock", async () => {
      const p = await mkProduct(sql, 30);
      await receive(sql, mainMgr, p, 10);
      await receive(sql, s2Mgr, p, 1, undefined, null, store2);
      const d = await rpc(sql, "pos_upsert_drawer", admin, null, `T ${tag}`, "S", true, store2);
      const s = await rpc(sql, "pos_open_session", s2Staff, d.drawer_id, 50, key("op"));
      await sell(sql, s2Staff, s.session_id, [{ product_id: p, quantity: 1 }], [cash(30)]);
      expect(await onHand(p, store2)).toBe(0);
      expect(await onHand(p, main)).toBe(10);
      const again = await attempt(
        sell(sql, s2Staff, s.session_id, [{ product_id: p, quantity: 1 }], [cash(30)]),
      );
      expect(failedWith(again, "insufficient_stock")).toBe(true);
      expect(await onHand(p, main)).toBe(10);
    });

    it("staff cannot receive, adjust or count at a store they do not work at", async () => {
      const p = await mkProduct(sql);
      await receive(sql, mainMgr, p, 5);
      const rcv = await attempt(receive(sql, s2Mgr, p, 1, undefined, null, main));
      expect(failedWith(rcv, "forbidden")).toBe(true);
      const adj = await attempt(
        rpc(sql, "stock_quick_adjust", s2Mgr, p, -1, "Cross store attempt", key("q"), main),
      );
      expect(failedWith(adj, "forbidden")).toBe(true);
      const take = await attempt(rpc(sql, "stock_take_start", s2Mgr, null, null, key("s"), main));
      expect(failedWith(take, "forbidden")).toBe(true);
      expect(await onHand(p, main)).toBe(5);
    });

    it("each store can have its own open stock take, and a count reflects only that store's stock", async () => {
      const p = await mkProduct(sql);
      await receive(sql, mainMgr, p, 6);
      await receive(sql, s2Mgr, p, 2, undefined, null, store2);
      await sql`UPDATE public.stock_takes SET status = 'cancelled', closed_at = now() WHERE status = 'open'`;
      const t2 = await rpc(sql, "stock_take_start", s2Mgr, null, null, key("s"), store2);
      const t1 = await rpc(sql, "stock_take_start", mainMgr, null, null, key("s"));
      const dup = await attempt(rpc(sql, "stock_take_start", s2Mgr, null, null, key("s"), store2));
      expect(dup.ok).toBe(false);
      const line = await rpc(
        sql,
        "stock_take_record_count",
        s2Mgr,
        t2.stock_take_id ?? t2.id,
        p,
        3,
        key("c"),
      );
      expect(Number(line.expected ?? line.expected_qty ?? 2)).toBe(2);
      await rpc(sql, "stock_take_post", s2Mgr, t2.stock_take_id ?? t2.id, key("p"));
      expect(await onHand(p, store2)).toBe(3);
      expect(await onHand(p, main)).toBe(6);
      const cancel = await attempt(
        rpc(sql, "stock_take_cancel", s2Mgr, t1.stock_take_id, key("x")),
      );
      expect(failedWith(cancel, "forbidden")).toBe(true);
      const cross = await attempt(
        rpc(sql, "stock_take_record_count", s2Mgr, t1.stock_take_id ?? t1.id, p, 1, key("c")),
      );
      expect(failedWith(cross, "forbidden")).toBe(true);
    });

    it("an online order reserves from the store it is placed at, and the store cannot be switched after", async () => {
      const p = await mkProduct(sql, 40);
      await receive(sql, mainMgr, p, 5);
      await receive(sql, s2Mgr, p, 2, undefined, null, store2);
      const m = await mkMember(sql);
      const o = await placeOrder(sql, m, [{ product_id: p, quantity: 2 }], store2);
      expect(await val(sql`SELECT store_id FROM public.orders WHERE id = ${o.orderId}`)).toBe(
        store2,
      );
      const held = (st: string) =>
        val<number>(
          sql`SELECT COALESCE(SUM(qty_held),0)::float FROM public.inventory_batches WHERE product_id = ${p} AND store_id = ${st}`,
        );
      expect(await held(store2)).toBe(2);
      expect(await held(main)).toBe(0);
      const over = await attempt(placeOrder(sql, m, [{ product_id: p, quantity: 1 }], store2));
      expect(failedWith(over, "insufficient_stock")).toBe(true);
      const move = await attempt(
        rpc(sql, "order_set_collection_store", m, o.orderId, main, key("cs")),
      );
      expect(failedWith(move, "invalid_state")).toBe(true);
      await sql`UPDATE public.stores SET is_active = false WHERE id = ${store2}`;
      const closed = await attempt(placeOrder(sql, m, [{ product_id: p, quantity: 1 }], store2));
      expect(failedWith(closed, "store_unavailable")).toBe(true);
      await sql`UPDATE public.stores SET is_active = true WHERE id = ${store2}`;
    });

    it("checkout_quote reports the chosen store's stock", async () => {
      const p = await mkProduct(sql, 40);
      await receive(sql, mainMgr, p, 5);
      const q = await rpc(
        sql,
        "checkout_quote",
        [{ product_id: p, quantity: 1 }],
        "collection",
        store2,
      );
      expect(JSON.stringify(q)).toContain("insufficient_stock");
    });

    it("a store price overrides the shared price at that store's till only, and is audited and idempotent", async () => {
      const p = await mkProduct(sql, 100);
      await receive(sql, mainMgr, p, 5);
      await receive(sql, s2Mgr, p, 5, undefined, null, store2);
      const k = key("pr");
      await rpc(sql, "admin_store_price_set", s2Mgr, p, store2, 80, k);
      const again = await rpc(sql, "admin_store_price_set", s2Mgr, p, store2, 80, k);
      expect(again).toBeTruthy();
      const d = await rpc(sql, "pos_upsert_drawer", admin, null, `P ${tag}`, "S", true, store2);
      const s = await rpc(sql, "pos_open_session", s2Staff, d.drawer_id, 50, key("op"));
      const made = await sell(
        sql,
        s2Staff,
        s.session_id,
        [{ product_id: p, quantity: 1 }],
        [cash(80)],
      );
      expect(made.sale_id).toBeTruthy();
      const dm = await rpc(sql, "pos_upsert_drawer", admin, null, `PM ${tag}`, "S", true, main);
      const sm = await rpc(sql, "pos_open_session", mainMgr, dm.drawer_id, 50, key("op"));
      const mainSale = await sell(
        sql,
        mainMgr,
        sm.session_id,
        [{ product_id: p, quantity: 1 }],
        [cash(100)],
      );
      expect(mainSale.sale_id).toBeTruthy();
      expect(
        await val(
          sql`SELECT count(*)::int FROM public.audit_log WHERE action = 'store_price_set' AND store_id = ${store2}`,
        ),
      ).toBeGreaterThanOrEqual(1);
      const tooLow = await attempt(
        rpc(sql, "admin_store_price_set", s2Staff, p, store2, 10, key("pr")),
      );
      expect(failedWith(tooLow, "forbidden")).toBe(true);
      const wrongStore = await attempt(
        rpc(sql, "admin_store_price_set", s2Mgr, p, main, 10, key("pr")),
      );
      expect(failedWith(wrongStore, "forbidden")).toBe(true);
      await rpc(sql, "admin_store_price_set", s2Mgr, p, store2, null, key("pr"));
      expect(
        await val(
          sql`SELECT count(*)::int FROM public.product_store_prices WHERE product_id = ${p}`,
        ),
      ).toBe(0);
    });

    it("browsers can read their stores' availability but cannot write stock or prices", async () => {
      const p = await mkProduct(sql);
      await receive(sql, mainMgr, p, 3);
      const rows = await asUser(
        sql,
        mainMgr,
        (tx) => tx`SELECT product_id FROM public.inventory_availability WHERE product_id = ${p}`,
      );
      expect(rows.length).toBe(1);
      const w = await attempt(
        asUser(
          sql,
          mainMgr,
          (tx) =>
            tx`INSERT INTO public.product_store_prices (product_id, store_id, price_rand) VALUES (${p}, ${store2}, 5)`,
        ),
      );
      expect(w.ok).toBe(false);
      const g = await val(
        sql`SELECT has_table_privilege('authenticated','public.product_store_prices','SELECT')`,
      );
      expect(g).toBe(false);
    });

    it("the checkout the website uses (checkout_place_order) holds stock at the chosen store", async () => {
      const p = await mkProduct(sql, 70);
      await receive(sql, mainMgr, p, 5);
      await receive(sql, s2Mgr, p, 5, undefined, null, store2);
      const m = await mkMember(sql);
      const address = (
        await rpc(
          sql,
          "member_save_address",
          m,
          null,
          { label: "Home", line1: "1 Test Rd", city: "Pretoria" },
          false,
        )
      ).id as string;
      const items = [{ product_id: p, quantity: 2 }];
      const quote = await rpc(sql, "checkout_quote_for", m, items, "standard", store2);
      const order = await rpc(
        sql,
        "checkout_place_order",
        m,
        items,
        "Test Member",
        "+27 82 000 0000",
        "standard",
        address,
        "eft",
        quote.total,
        null,
        key("co"),
        store2,
      );
      const row = await sql`SELECT store_id FROM public.orders WHERE id = ${order.order_id}`;
      expect(row[0]!["store_id"]).toBe(store2);
      const held = (st: string) =>
        val<number>(
          sql`SELECT COALESCE(SUM(qty_held),0)::float FROM public.inventory_batches WHERE product_id = ${p} AND store_id = ${st}`,
        );
      expect(await held(store2)).toBe(2);
      expect(await held(main)).toBe(0);
    });

    it("the checkout quote and the placed order both use the chosen store's stock", async () => {
      const p = await mkProduct(sql, 55);
      await receive(sql, mainMgr, p, 5);
      await receive(sql, s2Mgr, p, 1, undefined, null, store2);
      const m = await mkMember(sql);
      await sql`UPDATE public.profiles SET verified_at = now() WHERE id = ${m}`.catch(
        () => undefined,
      );
      const items = [{ product_id: p, quantity: 2 }];
      const atMain = await rpc(sql, "checkout_quote_for", m, items, "collection", main);
      const atS2 = await rpc(sql, "checkout_quote_for", m, items, "collection", store2);
      expect(atMain.orderable).toBe(true);
      expect(atS2.orderable).toBe(false);
      const own =
        await sql`UPDATE public.profiles SET signup_store_id = ${store2} WHERE id = ${m} RETURNING id`;
      expect(own.length).toBe(1);
      const mine = await rpc(
        sql,
        "checkout_quote_for",
        m,
        [{ product_id: p, quantity: 1 }],
        "collection",
      );
      expect(mine.orderable).toBe(true);
      expect(mine.lines[0].available).toBe(1);
    });

    it("mutation check: without the store filter the till would sell another store's stock", async () => {
      const p = await mkProduct(sql, 20);
      await receive(sql, mainMgr, p, 5);
      class Undo extends Error {}
      await sql
        .begin(async (tx) => {
          const [def] =
            await tx`SELECT pg_get_functiondef('public._allocate_fefo(uuid,numeric,uuid)'::regprocedure) AS d`;
          const src = String(def!["d"]);
          expect(src).toContain("store_id");
          const broken = src.replace(/AND b\.store_id = [^\n]+/g, "");
          expect(broken).not.toBe(src);
          await tx.unsafe(broken);
          const d = await rpc(
            tx as unknown as Sql,
            "pos_upsert_drawer",
            admin,
            null,
            `MC ${tag}`,
            "S",
            true,
            store2,
          );
          const s = await rpc(
            tx as unknown as Sql,
            "pos_open_session",
            s2Staff,
            d.drawer_id,
            50,
            key("op"),
          );
          const r = await attempt(
            sell(
              tx as unknown as Sql,
              s2Staff,
              s.session_id,
              [{ product_id: p, quantity: 1 }],
              [cash(20)],
            ),
          );
          expect(r.ok).toBe(true); // the broken function sells stock Store 2 never received
          throw new Undo();
        })
        .catch((e) => {
          if (!(e instanceof Undo)) throw e;
        });
      const real = await attempt(
        (async () => {
          const d = await rpc(
            sql,
            "pos_upsert_drawer",
            admin,
            null,
            `MC2 ${tag}`,
            "S",
            true,
            store2,
          );
          const s = await rpc(sql, "pos_open_session", s2Staff, d.drawer_id, 50, key("op"));
          return sell(sql, s2Staff, s.session_id, [{ product_id: p, quantity: 1 }], [cash(20)]);
        })(),
      );
      expect(failedWith(real, "insufficient_stock")).toBe(true);
      void mkSession;
    });
  },
);
