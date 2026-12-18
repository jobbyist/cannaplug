import { useCallback, useEffect, useState } from "react";
import { deviceLabel, pushSupport, urlBase64ToUint8Array } from "@/lib/pwa/admin-pwa";
import {
  getPushConfigFn,
  pushStatusFn,
  sendTestPushFn,
  subscribePushFn,
  unsubscribePushFn,
} from "@/lib/push.functions";
import { isStandalone } from "./useAdminPwa";

export type PushState =
  "loading" | "unsupported" | "ios-install-first" | "not-configured" | "denied" | "off" | "on";

const READY_TIMEOUT_MS = 8000;

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  // Only the admin worker (scope /admin) carries push; never accept another registration.
  const isAdmin = (r: ServiceWorkerRegistration | undefined | null) =>
    !!r && new URL(r.scope).pathname.startsWith("/admin");
  const existing = await navigator.serviceWorker.getRegistration("/admin");
  if (isAdmin(existing)) return existing!;
  const ready = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), READY_TIMEOUT_MS)),
  ]);
  return isAdmin(ready) ? ready : null;
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

const keysOf = (sub: PushSubscription) => {
  const j = sub.toJSON() as { keys?: { p256dh?: string; auth?: string } };
  return { p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" };
};

/** Staff push on this device: what state it is in, and turning it on / off. */
export function useStaffPush(enabled: boolean) {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  const save = useCallback(async (sub: PushSubscription) => {
    const { p256dh, auth } = keysOf(sub);
    await subscribePushFn({
      data: {
        key: crypto.randomUUID(),
        endpoint: sub.endpoint,
        p256dh,
        auth,
        device: deviceLabel(navigator.userAgent),
      },
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      const support = pushSupport({
        userAgent: navigator.userAgent,
        standalone: isStandalone(),
        hasServiceWorker: "serviceWorker" in navigator,
        hasPushManager: "PushManager" in window,
        hasNotification: "Notification" in window,
      });
      if (support !== "supported") return alive && setState(support);
      try {
        const { publicKey: k } = await getPushConfigFn();
        if (!alive) return;
        if (!k) return setState("not-configured");
        setPublicKey(k);
        if (Notification.permission === "denied") return setState("denied");
        const reg = await registration();
        const sub = await reg?.pushManager.getSubscription();
        if (!alive) return;
        if (!sub || Notification.permission !== "granted") return setState("off");
        // The server key changed (rotated): the old subscription can never receive, so make a new one.
        if (!sameKey(sub.options?.applicationServerKey, urlBase64ToUint8Array(k))) {
          await sub.unsubscribe().catch(() => undefined);
          return setState("off");
        }
        const status = await pushStatusFn({ data: { endpoint: sub.endpoint } });
        if (!status.this_device) await save(sub); // e.g. another staff member signed in on this tablet before
        if (alive) setState("on");
      } catch {
        if (alive) setState("off");
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled, save]);

  const turnOn = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await registration();
      if (!reg) throw new Error("The app is still starting. Try again in a moment.");
      const key = urlBase64ToUint8Array(publicKey);
      let sub = await reg.pushManager.getSubscription();
      // A subscription made with an older server key can never receive: replace it.
      if (sub && !sameKey(sub.options?.applicationServerKey, key)) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key as BufferSource,
      });
      await save(sub);
      setState("on");
      await sendTestPushFn({ data: { endpoint: sub.endpoint } }).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not turn on notifications.");
    } finally {
      setBusy(false);
    }
  }, [publicKey, save]);

  const turnOff = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const reg = await registration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePushFn({ data: { key: crypto.randomUUID(), endpoint: sub.endpoint } });
        await sub.unsubscribe().catch(() => undefined);
      }
      setState("off");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not turn off notifications.");
    } finally {
      setBusy(false);
    }
  }, []);

  const test = useCallback(async () => {
    const reg = await registration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    setBusy(true);
    try {
      const r = await sendTestPushFn({ data: { endpoint: sub.endpoint } });
      if (!r.ok)
        setError("The test notification could not be sent. Turn notifications off and on again.");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, turnOn, turnOff, test };
}
