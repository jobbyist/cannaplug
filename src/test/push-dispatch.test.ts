import { describe, expect, it, vi } from "vitest";
import { dispatchPushBatch, isGone, payloadFor, type PushRow } from "@/lib/push/dispatch";
import { vapidFromEnv } from "@/lib/push/push.server";

const row = (id: number, over: Partial<PushRow> = {}): PushRow => ({
  id,
  endpoint: `https://push.test/${id}`,
  p256dh: "p",
  auth: "a",
  title: "Orders to pack",
  body: "3 paid orders are waiting to be packed.",
  kind: "reminder",
  notification_id: "00000000-0000-0000-0000-000000000001",
  attempts: 1,
  ...over,
});

describe("staff push dispatcher", () => {
  it("builds a short payload that opens the admin and replaces earlier pushes for the same notice", () => {
    const p = payloadFor(row(1, { body: "x".repeat(400), title: "  Hi  " }));
    expect(p.title).toBe("Hi");
    expect(p.body.length).toBeLessThanOrEqual(180);
    expect(p.tag).toBe("notice-00000000-0000-0000-0000-000000000001");
    expect(p.url.startsWith("/admin")).toBe(true);
  });

  it("reports sent, failed (retry) and gone (switch device off) rows back to the database", async () => {
    const complete = vi.fn(async () => undefined);
    const db = { claim: async () => [row(1), row(2), row(3), row(4)], complete };
    const send = vi.fn(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/2")) return { ok: false as const, status: 500, error: "http_500" };
      if (s.endpoint.endsWith("/3")) return { ok: false as const, status: 410, error: "http_410" };
      if (s.endpoint.endsWith("/4")) throw new Error("network down");
      return { ok: true as const };
    });
    const r = await dispatchPushBatch(db, send);
    expect(r).toEqual({ claimed: 4, sent: 1, failed: 2, gone: 1 });
    expect(complete).toHaveBeenCalledWith(1, true, null, false);
    expect(complete).toHaveBeenCalledWith(2, false, "http_500", false);
    expect(complete).toHaveBeenCalledWith(3, false, "http_410", true);
    expect(complete).toHaveBeenCalledWith(4, false, "network down", false);
  });

  it("treats only 404 and 410 as a device that is gone (mutation: 500 must retry)", () => {
    expect(isGone(404)).toBe(true);
    expect(isGone(410)).toBe(true);
    expect(isGone(500)).toBe(false);
    expect(isGone(429)).toBe(false);
    expect(isGone(null)).toBe(false);
  });

  it("is off without both VAPID keys", () => {
    expect(vapidFromEnv({})).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: "a" })).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" })?.subject).toMatch(
      /^mailto:/,
    );
  });
});
