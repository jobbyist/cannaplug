import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  attempt,
  connect,
  failedWith,
  key,
  mkUser,
  rpc,
  uid,
  val,
  type Sql,
} from "./helpers";

/** Staff push notifications (20261218001000) — real PostgreSQL: devices, who gets which notice, the dispatcher. */
describe.skipIf(!DB_URL)("staff push notifications (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let manager: string;
  let budtender: string;
  let member: string;
  let store2: string;
  let s2Budtender: string;
  const P256 = "B" + "k".repeat(86);
  const ep = () => `https://push.example.test/${uid()}`;
  const tag = uid().slice(0, 6);

  const subscribe = (actor: string, endpoint: string, label = "Till") =>
    rpc(sql, "staff_push_subscribe", actor, endpoint, P256, "authsecret01", label, key("ps"));
  const publish = (actor: string, title: string, audience = "budtender") =>
    rpc(
      sql,
      "team_notification_save",
      actor,
      null,
      title,
      "Body text",
      "update",
      audience,
      "published",
      false,
      null,
      null,
      null,
      key("tn"),
    );
  const queuedFor = (notificationId: string) =>
    sql`SELECT s.user_id FROM public.team_push_outbox o JOIN public.staff_push_subscriptions s ON s.id = o.subscription_id
        WHERE o.notification_id = ${notificationId}`.then((rows) =>
      rows.map((r) => r["user_id"] as string),
    );

  beforeAll(async () => {
    sql = connect(10);
    admin = await mkUser(sql, "admin");
    manager = await mkUser(sql, "manager");
    budtender = await mkUser(sql, "budtender");
    member = await mkUser(sql, "customer");
    const saved = await rpc(
      sql,
      "admin_store_save",
      admin,
      null,
      `p2-${tag}`,
      `Push Store ${tag}`,
      null,
      null,
      null,
      true,
      key("st"),
    );
    store2 = saved.id;
    s2Budtender = await mkUser(sql, "budtender");
    await rpc(sql, "admin_staff_store_set", admin, s2Budtender, `{${store2}}`, key("ss"));
  });
  afterAll(async () => void (await sql.end()));

  it("staff turn a device on and off (audited, idempotent); members cannot", async () => {
    const e = ep();
    const k = key("ps");
    const a = await rpc(sql, "staff_push_subscribe", budtender, e, P256, "authsecret01", "Till", k);
    const b = await rpc(sql, "staff_push_subscribe", budtender, e, P256, "authsecret01", "Till", k);
    expect(b.replayed).toBe(true);
    expect(b.id).toBe(a.id);
    expect((await rpc(sql, "staff_push_status", budtender, e)).this_device).toBe(true);
    expect(
      await val(
        sql`SELECT count(*)::int FROM public.audit_log WHERE action = 'staff_push_subscribed' AND entity_id = ${a.id}`,
      ),
    ).toBe(1);
    expect(failedWith(await attempt(subscribe(member, ep())), "forbidden")).toBe(true);
    expect((await rpc(sql, "staff_push_unsubscribe", budtender, e, key("pu"))).removed).toBe(true);
    expect((await rpc(sql, "staff_push_status", budtender, e)).this_device).toBe(false);
  });

  it("rejects an endpoint that is not https or keys of the wrong size", async () => {
    expect(
      failedWith(
        await attempt(
          rpc(
            sql,
            "staff_push_subscribe",
            budtender,
            "http://x.test/a",
            P256,
            "authsecret01",
            null,
            key("ps"),
          ),
        ),
        "invalid_input",
      ),
    ).toBe(true);
    expect(
      failedWith(
        await attempt(
          rpc(
            sql,
            "staff_push_subscribe",
            budtender,
            ep(),
            "short",
            "authsecret01",
            null,
            key("ps"),
          ),
        ),
        "invalid_input",
      ),
    ).toBe(true);
  });

  it("a device signed in by someone else moves to them; nobody can switch off another person's device", async () => {
    const e = ep();
    await subscribe(budtender, e);
    await subscribe(manager, e);
    expect(
      await val(sql`SELECT user_id FROM public.staff_push_subscriptions WHERE endpoint = ${e}`),
    ).toBe(manager);
    expect((await rpc(sql, "staff_push_unsubscribe", budtender, e, key("pu"))).removed).toBe(false);
    expect(
      await val(
        sql`SELECT count(*)::int FROM public.staff_push_subscriptions WHERE endpoint = ${e}`,
      ),
    ).toBe(1);
  });

  it("a published notice is queued for every allowed device, not its author, and not below its audience", async () => {
    await subscribe(budtender, ep());
    await subscribe(manager, ep());
    await subscribe(admin, ep());
    const forAll = await publish(manager, `All staff ${tag}`);
    const all = await queuedFor(forAll.id);
    expect(all).toEqual(expect.arrayContaining([budtender, admin]));
    expect(all).not.toContain(manager);
    const forManagers = await publish(admin, `Managers only ${tag}`, "manager");
    const mgr = await queuedFor(forManagers.id);
    expect(mgr).toContain(manager);
    expect(mgr).not.toContain(budtender);
  });

  it("drafts are not pushed; publishing later is; a store notice reaches only that store's staff", async () => {
    await subscribe(s2Budtender, ep());
    const draft = await rpc(
      sql,
      "team_notification_save",
      manager,
      null,
      `Draft ${tag}`,
      "x",
      "update",
      "budtender",
      "draft",
      false,
      null,
      null,
      null,
      key("tn"),
    );
    expect(await queuedFor(draft.id)).toEqual([]);
    await rpc(
      sql,
      "team_notification_save",
      manager,
      draft.id,
      `Draft ${tag}`,
      "x",
      "update",
      "budtender",
      "published",
      false,
      null,
      null,
      null,
      key("tn"),
    );
    expect((await queuedFor(draft.id)).length).toBeGreaterThan(0);
    const [n] =
      await sql`INSERT INTO public.team_notifications (title, body, kind, min_role, status, published_at, store_id)
      VALUES (${`Store two ${tag}`}, 'x', 'update', 'budtender', 'published', now(), ${store2}) RETURNING id`;
    const who = await queuedFor(n!["id"] as string);
    expect(who).toContain(s2Budtender);
    expect(who).not.toContain(budtender);
  });

  it("a shrinking alert count (no updated_at bump) does not push again", async () => {
    const [n] =
      await sql`INSERT INTO public.team_notifications (title, body, kind, min_role, status, published_at)
      VALUES (${`Quiet ${tag}`}, 'x', 'alert', 'budtender', 'published', now()) RETURNING id, updated_at`;
    const before = (await queuedFor(n!["id"] as string)).length;
    await sql`UPDATE public.team_notifications SET body = 'y' WHERE id = ${n!["id"] as string}`;
    expect((await queuedFor(n!["id"] as string)).length).toBe(before);
  });

  it("the dispatcher claims each row once, retries with backoff, and switches off a device that is gone", async () => {
    const e = ep();
    const s = await subscribe(budtender, e);
    const n = await publish(manager, `Dispatch ${tag}`);
    const rows =
      await sql`SELECT * FROM public.push_claim(200, 60) WHERE notification_id = ${n.id}`;
    const mine = rows.find((r) => r["endpoint"] === e)!;
    expect(mine["title"]).toBe(`Dispatch ${tag}`);
    const again =
      await sql`SELECT id FROM public.push_claim(200, 60) WHERE notification_id = ${n.id}`;
    expect(again.map((r) => r["id"])).not.toContain(mine["id"]);
    await rpc(sql, "push_complete", mine["id"], false, "http_500", false);
    expect(
      await val(
        sql`SELECT next_attempt_at > now() FROM public.team_push_outbox WHERE id = ${mine["id"] as string}`,
      ),
    ).toBe(true);
    await sql`UPDATE public.team_push_outbox SET next_attempt_at = now() WHERE id = ${mine["id"] as string}`;
    await sql`SELECT * FROM public.push_claim(200, 60)`;
    await rpc(sql, "push_complete", mine["id"], false, "http_410", true);
    expect(
      await val(
        sql`SELECT disabled_at IS NOT NULL FROM public.staff_push_subscriptions WHERE id = ${s.id}`,
      ),
    ).toBe(true);
    const later = await publish(manager, `After gone ${tag}`);
    expect(
      await val(
        sql`SELECT count(*)::int FROM public.team_push_outbox WHERE notification_id = ${later.id} AND subscription_id = ${s.id}`,
      ),
    ).toBe(0);
  });

  it("an archived notice is not sent", async () => {
    await subscribe(budtender, ep());
    const n = await publish(manager, `Archived ${tag}`);
    await rpc(
      sql,
      "team_notification_save",
      manager,
      n.id,
      `Archived ${tag}`,
      "Body text",
      "update",
      "budtender",
      "archived",
      false,
      null,
      null,
      null,
      key("tn"),
    );
    const rows =
      await sql`SELECT * FROM public.push_claim(200, 60) WHERE notification_id = ${n.id}`;
    expect(rows).toHaveLength(0);
  });

  it("browsers cannot read devices or the queue, nor call the functions (mutation check: grants stay revoked)", async () => {
    const r = await attempt(
      asUser(sql, budtender, (tx) => tx`SELECT * FROM public.staff_push_subscriptions`),
    );
    expect(r.ok).toBe(false);
    const q = await attempt(
      asUser(sql, budtender, (tx) => tx`SELECT * FROM public.team_push_outbox`),
    );
    expect(q.ok).toBe(false);
    const f = await attempt(asUser(sql, budtender, (tx) => tx`SELECT public.push_claim(1, 60)`));
    expect(f.ok).toBe(false);
    for (const t of ["staff_push_subscriptions", "team_push_outbox"])
      expect(await val(sql`SELECT relrowsecurity FROM pg_class WHERE relname = ${t}`)).toBe(true);
    for (const fn of [
      "staff_push_subscribe",
      "staff_push_unsubscribe",
      "push_claim",
      "push_complete",
    ])
      expect(
        await val(
          sql`SELECT has_function_privilege('authenticated', oid, 'EXECUTE') FROM pg_proc WHERE proname = ${fn}`,
        ),
      ).toBe(false);
  });
});
