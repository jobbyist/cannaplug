/**
 * Staff push dispatcher, pure so it is unit-tested: claim due rows, build each payload, send, report back.
 * The database decides who gets what (team_push_outbox); this only delivers.
 */
export type PushRow = {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  body: string;
  kind: string;
  notification_id: string;
  attempts: number;
};

export type PushPayload = {
  title: string;
  body: string;
  tag: string;
  url: string;
  kind: string;
};

export type SendOutcome = { ok: true } | { ok: false; status: number | null; error: string };

export type PushDb = {
  claim(limit: number, leaseSeconds: number): Promise<PushRow[]>;
  complete(id: number, ok: boolean, error: string | null, gone: boolean): Promise<void>;
};

export type PushSender = (
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
) => Promise<SendOutcome>;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** What the device shows. Tapping it opens the admin at the notices; one tag per notice so updates replace. */
export function payloadFor(
  row: Pick<PushRow, "title" | "body" | "kind" | "notification_id">,
): PushPayload {
  return {
    title: clip(row.title.trim(), 80),
    body: clip(row.body.trim().replace(/\s+/g, " "), 180),
    tag: `notice-${row.notification_id}`,
    url: "/admin?notice=" + encodeURIComponent(row.notification_id),
    kind: row.kind,
  };
}

/** 404 / 410: the device unsubscribed or the browser was reset — never retry it. */
export const isGone = (status: number | null) => status === 404 || status === 410;

export async function dispatchPushBatch(db: PushDb, send: PushSender, limit = 50) {
  const rows = await db.claim(limit, 60);
  let sent = 0;
  let failed = 0;
  let gone = 0;
  for (const row of rows) {
    let outcome: SendOutcome;
    try {
      outcome = await send(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        JSON.stringify(payloadFor(row)),
      );
    } catch (err) {
      outcome = { ok: false, status: null, error: err instanceof Error ? err.message : "error" };
    }
    if (outcome.ok) {
      sent += 1;
      await db.complete(row.id, true, null, false);
    } else {
      const g = isGone(outcome.status);
      if (g) gone += 1;
      else failed += 1;
      await db.complete(row.id, false, outcome.error.slice(0, 200), g);
    }
  }
  return { claimed: rows.length, sent, failed, gone };
}
