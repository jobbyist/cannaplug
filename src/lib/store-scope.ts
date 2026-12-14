import { useCallback, useEffect, useState } from "react";
import { getMyStoresFn } from "@/lib/stores.functions";

export type ScopeStore = Awaited<ReturnType<typeof getMyStoresFn>>[number];
const KEY = "cannaplug.admin.store";
const EVENT = "cannaplug-store-scope";

const read = (): string | null => {
  try {
    return window.localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
};

/** The store the admin is looking at: null means "all my stores". Only a light per-browser convenience; the server checks
 * every request against the staff member's real store access. */
export function useStoreScope(enabled = true) {
  const [stores, setStores] = useState<ScopeStore[]>([]);
  const [storeId, setStoreIdState] = useState<string | null>(null);

  useEffect(() => {
    setStoreIdState(read());
    const on = () => setStoreIdState(read());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    getMyStoresFn()
      .then((s) => {
        if (!live) return;
        setStores(s);
        // A remembered store the person no longer works at is dropped.
        const cur = read();
        if (cur && !s.some((x) => x.id === cur)) {
          try {
            window.localStorage.removeItem(KEY);
          } catch {
            /* ignore */
          }
          setStoreIdState(null);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [enabled]);

  const setStoreId = useCallback((id: string | null) => {
    try {
      if (id) window.localStorage.setItem(KEY, id);
      else window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const current = stores.find((s) => s.id === storeId) ?? null;
  return { stores, storeId: current ? current.id : null, current, setStoreId };
}
