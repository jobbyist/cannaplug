/* CannaPlug Admin service worker: installable app + staff push notifications. NOTHING IS CACHED.
 *
 * The storefront's caching worker was switched off on 27 Oct 2026 because it served stale pages and scripts. This
 * worker deliberately has no fetch handler and opens no cache: every request goes straight to the network exactly
 * as if no worker existed, so staff always run the latest admin. It only:
 *   - lets the admin be installed (desktop, Android; iOS via Add to Home Screen),
 *   - shows push notifications sent for team notices, and
 *   - opens / focuses the admin when one is tapped (same-origin /admin links only).
 * Scope: /admin. The storefront's kill-switch worker (/sw.js, scope /) is a different registration.
 */
const ADMIN_PREFIX = "/admin";

function safeUrl(raw) {
  try {
    const u = new URL(raw || ADMIN_PREFIX, self.location.origin);
    if (u.origin !== self.location.origin || !u.pathname.startsWith(ADMIN_PREFIX))
      return ADMIN_PREFIX;
    return u.pathname + u.search + u.hash;
  } catch {
    return ADMIN_PREFIX;
  }
}

function parse(data) {
  try {
    const p = data ? data.json() : {};
    return {
      title: typeof p.title === "string" && p.title ? p.title.slice(0, 80) : "CannaPlug",
      body: typeof p.body === "string" ? p.body.slice(0, 200) : "",
      tag: typeof p.tag === "string" ? p.tag.slice(0, 80) : "cannaplug-admin",
      url: safeUrl(p.url),
      kind: p.kind,
    };
  } catch {
    return {
      title: "CannaPlug",
      body: "You have a new staff notice.",
      tag: "cannaplug-admin",
      url: ADMIN_PREFIX,
    };
  }
}

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

  self.addEventListener("push", (event) => {
    const n = parse(event.data);
    event.waitUntil(
      self.registration.showNotification(n.title, {
        body: n.body,
        tag: n.tag,
        renotify: true,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: n.url },
        requireInteraction: n.kind === "alert",
      }),
    );
  });

  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = safeUrl(event.notification.data && event.notification.data.url);
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
        for (const w of wins) {
          // Never navigate an open admin window: a till sale may be in progress. Focus it and let the page
          // decide (it only changes the section, without a reload).
          if (new URL(w.url).pathname.startsWith(ADMIN_PREFIX) && "focus" in w) {
            w.postMessage({ type: "cannaplug-open", url });
            return w.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
    );
  });
}

if (typeof module !== "undefined") module.exports = { safeUrl };
