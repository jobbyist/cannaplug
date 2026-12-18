/**
 * Staff app (installable /admin) rules. Pure so they are unit-tested.
 *
 * Install: Chrome / Edge / Samsung on desktop and Android give us `beforeinstallprompt`, so our own card calls the
 * browser's install dialog. iPhone / iPad have no install API: the card shows the Share → Add to Home Screen steps
 * (Safari, and Chrome / Edge on iOS 16.4+, which use the same Share sheet). Safari on a Mac shows File → Add to Dock.
 * Firefox cannot install web apps: no card. Never when already running as the installed app; after "Not now" the
 * card stays away for 14 days.
 *
 * Push: needs a service worker, PushManager and Notification. On iPhone / iPad that exists only inside the app
 * added to the Home Screen (iOS 16.4+), so in a Safari tab we explain "install first" instead of failing.
 */
export const ADMIN_INSTALL_DISMISSED_KEY = "cannaplug.admin.install.dismissedAt";
export const INSTALL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export type AdminInstallMode = "prompt" | "ios" | "mac-safari" | null;

export const isIos = (ua: string) =>
  /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile\//i.test(ua));

export const isMacSafari = (ua: string) =>
  /Macintosh/i.test(ua) &&
  !/Mobile\//i.test(ua) &&
  /Version\/[\d.]+.*Safari\//i.test(ua) &&
  !/Chrome|Chromium|Edg|Firefox|OPR/i.test(ua);

export function adminInstallMode(input: {
  standalone: boolean;
  hasPromptEvent: boolean;
  userAgent: string;
  dismissedAt: number | null;
  now: number;
}): AdminInstallMode {
  if (input.standalone) return null;
  if (input.dismissedAt !== null && input.now - input.dismissedAt < INSTALL_SNOOZE_MS) return null;
  if (input.hasPromptEvent) return "prompt";
  if (isIos(input.userAgent)) return "ios";
  if (isMacSafari(input.userAgent)) return "mac-safari";
  return null;
}

/** Same as adminInstallMode but ignoring the snooze: for the "Install app" menu item the person asked for. */
export const installAvailable = (i: Omit<Parameters<typeof adminInstallMode>[0], "dismissedAt">) =>
  adminInstallMode({ ...i, dismissedAt: null });

export type PushSupport = "supported" | "ios-install-first" | "unsupported";

export function pushSupport(input: {
  userAgent: string;
  standalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
}): PushSupport {
  if (isIos(input.userAgent) && !input.standalone) return "ios-install-first";
  if (input.hasServiceWorker && input.hasPushManager && input.hasNotification) return "supported";
  return "unsupported";
}

/** VAPID public key (base64url) → the bytes PushManager.subscribe wants. */
export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** A plain label so staff can tell their devices apart ("Chrome on Android"). No version numbers or ids. */
export function deviceLabel(ua: string): string {
  const os = /iPhone/i.test(ua)
    ? "iPhone"
    : /iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile\//i.test(ua))
      ? "iPad"
      : /Android/i.test(ua)
        ? "Android"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Macintosh/i.test(ua)
            ? "Mac"
            : /Linux/i.test(ua)
              ? "Linux"
              : "device";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /SamsungBrowser/i.test(ua)
      ? "Samsung Internet"
      : /CriOS|Chrome\//i.test(ua)
        ? "Chrome"
        : /FxiOS|Firefox\//i.test(ua)
          ? "Firefox"
          : /Safari\//i.test(ua)
            ? "Safari"
            : "Browser";
  return `${browser} on ${os}`;
}

/** Only ever switch to an /admin section from a push tap: same page, no reload. */
export function sectionFromPushUrl(url: unknown): string | null {
  if (typeof url !== "string" || !url.startsWith("/admin")) return null;
  const hash = url.split("#")[1];
  return hash && /^[a-z-]{2,30}$/.test(hash) ? hash : null;
}

export function readNumber(storage: Pick<Storage, "getItem"> | null, k: string): number | null {
  try {
    const v = Number(storage?.getItem(k));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
