import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertRole } from "@/lib/admin-data.server";
import { dispatchPushBatch, payloadFor, type PushDb, type PushSender } from "./dispatch";

type VapidConfig = { publicKey: string; privateKey: string; subject: string };

/** VAPID keys from the server environment. Without both keys push is simply off (the app says so). */
export function vapidFromEnv(
  env: Record<string, string | undefined> = process.env,
): VapidConfig | null {
  const publicKey = env["VAPID_PUBLIC_KEY"]?.trim();
  const privateKey = env["VAPID_PRIVATE_KEY"]?.trim();
  if (!publicKey || !privateKey) return null;
  const subject = env["VAPID_SUBJECT"]?.trim() || "mailto:admin@cannaplug012.co.za";
  return { publicKey, privateKey, subject };
}

async function webPushSender(cfg: VapidConfig): Promise<PushSender> {
  const webpush = (await import("web-push")).default;
  return async (sub, payload) => {
    try {
      await webpush.sendNotification(sub, payload, {
        vapidDetails: {
          subject: cfg.subject,
          publicKey: cfg.publicKey,
          privateKey: cfg.privateKey,
        },
        TTL: 60 * 60 * 6,
        urgency: "high",
      });
      return { ok: true };
    } catch (err) {
      const status =
        typeof err === "object" && err && "statusCode" in err
          ? Number((err as { statusCode: unknown }).statusCode)
          : null;
      return { ok: false, status, error: status ? `http_${status}` : "send_failed" };
    }
  };
}

const db: PushDb = {
  async claim(limit, lease) {
    const { data, error } = await supabaseAdmin.rpc(
      "push_claim" as never,
      {
        p_limit: limit,
        p_lease_seconds: lease,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data ?? []) as never;
  },
  async complete(id, ok, err, gone) {
    const { error } = await supabaseAdmin.rpc(
      "push_complete" as never,
      {
        p_id: id,
        p_ok: ok,
        p_error: err,
        p_gone: gone,
      } as never,
    );
    if (error) throw new Error(error.message);
  },
};

/** Cron / trigger entry point (no user): sends what the database queued. */
export async function runPushDispatch() {
  const cfg = vapidFromEnv();
  if (!cfg) return { configured: false, claimed: 0, sent: 0, failed: 0, gone: 0 };
  return { configured: true, ...(await dispatchPushBatch(db, await webPushSender(cfg))) };
}

/** The public key the browser needs to subscribe; staff only. */
export async function pushConfig(userId: string) {
  await assertRole(userId, "budtender");
  const cfg = vapidFromEnv();
  return { publicKey: cfg?.publicKey ?? null };
}

export async function subscribePush(
  userId: string,
  s: { endpoint: string; p256dh: string; auth: string; device: string | null },
  key: string,
) {
  await assertRole(userId, "budtender");
  const { data, error } = await supabaseAdmin.rpc(
    "staff_push_subscribe" as never,
    {
      p_actor: userId,
      p_endpoint: s.endpoint,
      p_p256dh: s.p256dh,
      p_auth: s.auth,
      p_device_label: s.device,
      p_idempotency_key: key,
    } as never,
  );
  if (error) throw error;
  return data as unknown as { id: string; devices: number };
}

/** Anyone signed in may switch off their own device (the database only removes the caller's own row). */
export async function unsubscribePush(userId: string, endpoint: string, key: string) {
  const { data, error } = await supabaseAdmin.rpc(
    "staff_push_unsubscribe" as never,
    {
      p_actor: userId,
      p_endpoint: endpoint,
      p_idempotency_key: key,
    } as never,
  );
  if (error) throw error;
  return data as unknown as { removed: boolean };
}

export async function pushStatus(userId: string, endpoint: string) {
  await assertRole(userId, "budtender");
  const { data, error } = await supabaseAdmin.rpc(
    "staff_push_status" as never,
    {
      p_actor: userId,
      p_endpoint: endpoint,
    } as never,
  );
  if (error) throw error;
  return data as unknown as { this_device: boolean; devices: number };
}

/** "Send a test" from the admin: straight to this device, so staff can see it works without bothering the team. */
export async function sendTestPush(userId: string, endpoint: string) {
  await assertRole(userId, "budtender");
  const cfg = vapidFromEnv();
  if (!cfg) return { ok: false as const, reason: "not_configured" };
  const { data, error } = await supabaseAdmin
    .from("staff_push_subscriptions" as never)
    .select("endpoint,p256dh,auth")
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
    .is("disabled_at", null)
    .maybeSingle();
  if (error) throw error;
  const row = data as { endpoint: string; p256dh: string; auth: string } | null;
  if (!row) return { ok: false as const, reason: "not_subscribed" };
  const send = await webPushSender(cfg);
  const out = await send(
    { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
    JSON.stringify({
      ...payloadFor({
        title: "Notifications are on",
        body: "This device will now get CannaPlug staff alerts.",
        kind: "update",
        notification_id: "test",
      }),
      url: "/admin",
    }),
  );
  return out.ok ? { ok: true as const } : { ok: false as const, reason: out.error };
}
