import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_URL,
  asUser,
  attempt,
  connect,
  failedWith,
  key,
  mkMember,
  mkUser,
  rpc,
  val,
  type Sql,
} from "./helpers";

/** Managers and admins add loyalty points by hand (20261218002000) — real PostgreSQL. */
describe.skipIf(!DB_URL)("manual loyalty points (real PostgreSQL)", () => {
  let sql: Sql;
  let admin: string;
  let manager: string;
  let budtender: string;
  beforeAll(async () => {
    sql = connect(10);
    admin = await mkUser(sql, "admin");
    manager = await mkUser(sql, "manager");
    budtender = await mkUser(sql, "budtender");
  });
  afterAll(async () => void (await sql.end()));

  const add = (
    actor: string,
    member: string,
    points: number,
    reason = "Goodwill gesture",
    k = key("lmp"),
  ) => rpc(sql, "loyalty_add_points", actor, member, points, reason, k);
  const account = async (id: string) =>
    (
      await sql`SELECT points_balance, lifetime_points FROM public.loyalty_accounts WHERE user_id = ${id}`
    )[0] as { points_balance: number; lifetime_points: number } | undefined;

  it("a manager adds points: balance and lifetime go up, a 'manual' ledger row and an audit row are written", async () => {
    const m = await mkMember(sql);
    const r = await add(manager, m, 4, "Owner asked: 4 points for Elias");
    expect(r.balance).toBe(4);
    expect(await account(m)).toMatchObject({ points_balance: 4, lifetime_points: 4 });
    const ledger =
      await sql`SELECT txn_type, source_type, points, source_id FROM public.loyalty_transactions WHERE user_id = ${m}`;
    expect(ledger).toEqual([
      expect.objectContaining({
        txn_type: "earn",
        source_type: "manual",
        points: 4,
        source_id: r.grant_id,
      }),
    ]);
    const audit =
      await sql`SELECT actor_user_id, metadata FROM public.audit_log WHERE action = 'loyalty_points_added' AND entity_id = ${m}`;
    expect(audit).toHaveLength(1);
    expect(audit[0]!["actor_user_id"]).toBe(manager);
    expect((audit[0]!["metadata"] as { reason: string }).reason).toBe(
      "Owner asked: 4 points for Elias",
    );
  });

  it("an admin may too; the same key never adds twice; a second addition adds up", async () => {
    const m = await mkMember(sql);
    const k = key("lmp");
    await add(admin, m, 3, "First", k);
    const again = await add(admin, m, 3, "First", k);
    expect(again.replayed).toBe(true);
    expect((await account(m))!.points_balance).toBe(3);
    await add(admin, m, 2, "Second");
    expect((await account(m))!.points_balance).toBe(5);
    const recent = await rpc(sql, "loyalty_manual_grants_recent", manager, m);
    expect(recent.map((g: { points: number }) => g.points)).toEqual([2, 3]);
  });

  it("budtenders and members are refused; no points to your own account (mutation check: the role gate)", async () => {
    const m = await mkMember(sql);
    expect(failedWith(await attempt(add(budtender, m, 1)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(add(m, m, 1)), "forbidden")).toBe(true);
    expect(failedWith(await attempt(add(manager, manager, 1)), "forbidden")).toBe(true);
    expect(
      failedWith(
        await attempt(rpc(sql, "loyalty_manual_grants_recent", budtender, m)),
        "forbidden",
      ),
    ).toBe(true);
    expect(await account(m)).toBeUndefined();
  });

  it("refuses 0, negative, more than 500 points, a missing reason and an unknown member", async () => {
    const m = await mkMember(sql);
    for (const p of [0, -2, 501])
      expect(failedWith(await attempt(add(manager, m, p)), "invalid_input")).toBe(true);
    expect(failedWith(await attempt(add(manager, m, 2, "  ")), "invalid_input")).toBe(true);
    expect(
      failedWith(await attempt(add(manager, crypto.randomUUID(), 2)), "member_not_found"),
    ).toBe(true);
  });

  it("browsers cannot read the grants or call the tool", async () => {
    const m = await mkMember(sql);
    expect(
      (await attempt(asUser(sql, manager, (tx) => tx`SELECT * FROM public.loyalty_manual_grants`)))
        .ok,
    ).toBe(false);
    expect(
      (
        await attempt(
          asUser(
            sql,
            manager,
            (tx) =>
              tx`SELECT public.loyalty_add_points(${manager}, ${m}, 1, 'x x x', 'kkkkkkkkkk')`,
          ),
        )
      ).ok,
    ).toBe(false);
    expect(
      await val(sql`SELECT relrowsecurity FROM pg_class WHERE relname = 'loyalty_manual_grants'`),
    ).toBe(true);
  });
});
