import { createFileRoute } from "@tanstack/react-router";

/**
 * Sends queued staff push notifications. Called by the database the moment a notice is queued (pg_net) and every
 * minute by pg_cron while anything is due, with the LOVABLE_CRON_SECRET bearer. Safe to run concurrently: rows are
 * claimed with SKIP LOCKED and leased.
 */
export const Route = createFileRoute("/api/public/push/dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        try {
          const { runPushDispatch } = await import("@/lib/push/push.server");
          return Response.json({ ok: true, ...(await runPushDispatch()) });
        } catch (err) {
          console.error("push dispatch failed", err instanceof Error ? err.message : "error");
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
