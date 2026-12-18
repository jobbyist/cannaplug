import { useCallback, useEffect, useState } from "react";
import {
  ADMIN_INSTALL_DISMISSED_KEY,
  adminInstallMode,
  installAvailable,
  readNumber,
  sectionFromPushUrl,
  type AdminInstallMode,
} from "@/lib/pwa/admin-pwa";
import {
  clearInstallPrompt,
  getInstallPrompt,
  onInstallPromptChange,
  setInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa/install-prompt";

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// Chrome can fire beforeinstallprompt before React mounts the admin, so listen as soon as this module loads.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own card instead of the browser's mini-infobar
    setInstallPrompt(e as BeforeInstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => clearInstallPrompt());
}

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** Registers the staff app's worker (no caching), and tracks whether / how the admin can be installed. */
export function useAdminPwa(onOpenSection?: (section: string) => void) {
  const [prompt, setPrompt] = useState(() => getInstallPrompt());
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setStandalone(isStandalone());
    setDismissedAt(readNumber(storage(), ADMIN_INSTALL_DISMISSED_KEY));
    setReady(true);
    const off = onInstallPromptChange(() => setPrompt(getInstallPrompt()));
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" }).catch(() => undefined);
    }
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: unknown } | null;
      if (data?.type !== "cannaplug-open") return;
      const section = sectionFromPushUrl(data.url);
      if (section) onOpenSection?.(section);
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const mq = window.matchMedia?.("(display-mode: standalone)");
    const onMode = () => setStandalone(isStandalone());
    mq?.addEventListener?.("change", onMode);
    return () => {
      off();
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      mq?.removeEventListener?.("change", onMode);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const base = { standalone, hasPromptEvent: !!prompt, userAgent: ua, now: Date.now() };
  const mode: AdminInstallMode = ready ? adminInstallMode({ ...base, dismissedAt }) : null;
  const available: AdminInstallMode = ready ? installAvailable(base) : null;

  /** Returns "steps" when the person must follow the Share-sheet / menu steps themselves. */
  const install = useCallback(async (): Promise<"installed" | "dismissed" | "steps"> => {
    const evt = getInstallPrompt();
    if (!evt) return "steps";
    await evt.prompt();
    const choice = await evt.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    clearInstallPrompt();
    return choice.outcome === "accepted" ? "installed" : "dismissed";
  }, []);

  const snooze = useCallback(() => {
    const now = Date.now();
    try {
      storage()?.setItem(ADMIN_INSTALL_DISMISSED_KEY, String(now));
    } catch {
      /* private mode: the card may come back next visit, which is harmless */
    }
    setDismissedAt(now);
  }, []);

  return { mode, available, standalone, install, snooze };
}
