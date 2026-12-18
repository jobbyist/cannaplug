import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { friendlyStaffErrors } from "@/lib/staff-errors.middleware";

const endpoint = z.string().url().startsWith("https://").max(1000);

/** Staff push: the browser sends its own subscription; the server takes the user from the verified token. */
export const getPushConfigFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(async ({ context }) =>
    (await import("@/lib/push/push.server")).pushConfig(context.userId),
  );

export const pushStatusFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ endpoint }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("@/lib/push/push.server")).pushStatus(context.userId, data.endpoint),
  );

export const subscribePushFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        key: z.string().min(8).max(100),
        endpoint,
        p256dh: z.string().min(20).max(200),
        auth: z.string().min(8).max(100),
        device: z.string().trim().max(120).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) =>
    (await import("@/lib/push/push.server")).subscribePush(
      context.userId,
      { endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth, device: data.device },
      data.key,
    ),
  );

export const unsubscribePushFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ key: z.string().min(8).max(100), endpoint }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("@/lib/push/push.server")).unsubscribePush(
      context.userId,
      data.endpoint,
      data.key,
    ),
  );

export const sendTestPushFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ endpoint }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("@/lib/push/push.server")).sendTestPush(context.userId, data.endpoint),
  );
