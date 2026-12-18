/** The staff app's own worker (/admin-sw.js, scope /admin) caches nothing and carries push: it is kept. */
export const isAdminWorker = (scope: string | undefined) => {
  try {
    return new URL(scope ?? "", "https://x.invalid").pathname.startsWith("/admin");
  } catch {
    return false;
  }
};

/**
 * While the PWA is off: remove any storefront service worker and CannaPlug cache this browser still has. No reload,
 * so an open till (or any form) carries on; the next page load is fresh from the network. The admin worker stays.
 */
export async function retireServiceWorkers(
  nav: Pick<Navigator, "serviceWorker"> | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator,
  cacheStore: Pick<CacheStorage, "keys" | "delete"> | undefined = typeof caches === "undefined"
    ? undefined
    : caches,
): Promise<number> {
  let removed = 0;
  try {
    if (nav && "serviceWorker" in nav && nav.serviceWorker) {
      for (const reg of await nav.serviceWorker.getRegistrations())
        if (!isAdminWorker(reg.scope) && (await reg.unregister())) removed += 1;
    }
    if (cacheStore)
      for (const name of await cacheStore.keys())
        if (name.startsWith("cannaplug-")) await cacheStore.delete(name);
  } catch {
    // best effort: the kill-switch /sw.js does the same from the worker side
  }
  return removed;
}
