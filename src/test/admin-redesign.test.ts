import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { TAB_MIN_ROLE, canSee } from "@/lib/admin-nav";
import {
  NAV_GROUPS,
  NEW_LABELS,
  groupOf,
  greeting,
  resolveAdminUi,
  visibleGroups,
} from "@/lib/admin-ui";
import {
  adminInstallMode,
  deviceLabel,
  installAvailable,
  INSTALL_SNOOZE_MS,
  pushSupport,
  sectionFromPushUrl,
  urlBase64ToUint8Array,
} from "@/lib/pwa/admin-pwa";
import { isAdminWorker, retireServiceWorkers } from "@/components/pwa/retire-service-workers";

const root = join(__dirname, "..", "..");
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const WIN_FIREFOX =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";

describe("new look / classic look", () => {
  it("defaults to the new look; ?ui= wins over the remembered choice", () => {
    expect(resolveAdminUi("", null)).toBe("new");
    expect(resolveAdminUi("", "classic")).toBe("classic");
    expect(resolveAdminUi("?ui=new", "classic")).toBe("new");
    expect(resolveAdminUi("?ui=classic&source=pwa", null)).toBe("classic");
    expect(resolveAdminUi("?ui=nonsense", null)).toBe("new");
  });

  it("every admin tab sits in exactly one menu group and has a label (none lost in the redesign)", () => {
    const grouped = NAV_GROUPS.flatMap((g) => g.tabs);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(Object.keys(TAB_MIN_ROLE).sort());
    for (const t of grouped) expect(NEW_LABELS[t]).toBeTruthy();
    expect(groupOf("pos")).toBe("sell");
    expect(groupOf("unknown")).toBe("home");
  });

  it("keeps role rules: a budtender sees no manager or admin tabs, and empty groups disappear", () => {
    const groups = visibleGroups((t) => canSee("budtender", t), {
      orders: 3,
      inventory: 5,
      payments: 9,
    });
    const tabs = groups.flatMap((g) => g.tabs.map((t) => t.id));
    for (const t of tabs) expect(canSee("budtender", t)).toBe(true);
    expect(tabs).not.toContain("payments");
    expect(tabs).not.toContain("billing");
    expect(groups.map((g) => g.id)).not.toContain("insights");
    expect(groups.find((g) => g.id === "orders")!.badge).toBe(3);
    const admin = visibleGroups((t) => canSee("admin", t), {});
    expect(admin.flatMap((g) => g.tabs)).toHaveLength(Object.keys(TAB_MIN_ROLE).length);
  });

  it("greets by South African time of day", () => {
    expect(greeting(8)).toBe("Good morning");
    expect(greeting(13)).toBe("Good afternoon");
    expect(greeting(19)).toBe("Good evening");
  });
});

describe("install prompt", () => {
  const base = {
    standalone: false,
    hasPromptEvent: false,
    dismissedAt: null,
    now: 1_000_000_000_000,
  };
  it("uses the browser's own dialog where it exists (Android, desktop Chrome/Edge)", () => {
    expect(adminInstallMode({ ...base, userAgent: ANDROID, hasPromptEvent: true })).toBe("prompt");
  });
  it("shows Share → Add to Home Screen on iPhone and File → Add to Dock in Mac Safari; nothing in Firefox", () => {
    expect(adminInstallMode({ ...base, userAgent: IPHONE })).toBe("ios");
    expect(adminInstallMode({ ...base, userAgent: MAC_SAFARI })).toBe("mac-safari");
    expect(adminInstallMode({ ...base, userAgent: WIN_FIREFOX })).toBeNull();
    expect(adminInstallMode({ ...base, userAgent: ANDROID })).toBeNull();
  });
  it("never when already installed; Not now hides the card for 14 days but not the menu item", () => {
    expect(adminInstallMode({ ...base, userAgent: IPHONE, standalone: true })).toBeNull();
    const dismissedAt = base.now - INSTALL_SNOOZE_MS + 1000;
    expect(adminInstallMode({ ...base, userAgent: IPHONE, dismissedAt })).toBeNull();
    expect(
      adminInstallMode({
        ...base,
        userAgent: IPHONE,
        dismissedAt: base.now - INSTALL_SNOOZE_MS - 1,
      }),
    ).toBe("ios");
    expect(
      installAvailable({
        standalone: false,
        hasPromptEvent: false,
        userAgent: IPHONE,
        now: base.now,
      }),
    ).toBe("ios");
  });
});

describe("push support", () => {
  const all = { hasServiceWorker: true, hasPushManager: true, hasNotification: true };
  it("on iPhone only inside the installed app", () => {
    expect(pushSupport({ ...all, userAgent: IPHONE, standalone: false })).toBe("ios-install-first");
    expect(pushSupport({ ...all, userAgent: IPHONE, standalone: true })).toBe("supported");
  });
  it("needs a worker, PushManager and Notification", () => {
    expect(pushSupport({ ...all, userAgent: ANDROID, standalone: false })).toBe("supported");
    expect(
      pushSupport({ ...all, hasPushManager: false, userAgent: ANDROID, standalone: false }),
    ).toBe("unsupported");
  });
  it("decodes the VAPID key and labels the device without versions or ids", () => {
    expect([...urlBase64ToUint8Array("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
    expect(deviceLabel(ANDROID)).toBe("Chrome on Android");
    expect(deviceLabel(IPHONE)).toBe("Safari on iPhone");
  });
  it("a push tap only ever opens an /admin section", () => {
    expect(sectionFromPushUrl("/admin#orders")).toBe("orders");
    expect(sectionFromPushUrl("/admin?notice=x")).toBeNull();
    expect(sectionFromPushUrl("https://evil.test/admin#orders")).toBeNull();
    expect(sectionFromPushUrl(42)).toBeNull();
  });
});

describe("admin service worker", () => {
  function runWorker() {
    const handlers: Record<string, (e: unknown) => unknown> = {};
    const shown: { title: string; opts: Record<string, unknown> }[] = [];
    const self = {
      location: { origin: "https://cannaplug012.co.za" },
      addEventListener: (t: string, fn: (e: unknown) => unknown) => (handlers[t] = fn),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn(), matchAll: vi.fn(async () => []), openWindow: vi.fn() },
      registration: {
        showNotification: vi.fn(
          async (title: string, opts: Record<string, unknown>) => void shown.push({ title, opts }),
        ),
      },
    };
    const mod = { exports: {} as { safeUrl?: (u: unknown) => string } };
    runInNewContext(readFileSync(join(root, "public/admin-sw.js"), "utf8"), {
      self,
      module: mod,
      URL,
    });
    return { handlers, shown, self, safeUrl: mod.exports.safeUrl! };
  }

  it("caches nothing: no fetch handler and no Cache API use (the Oct 2026 stale-page bug cannot return)", () => {
    const { handlers } = runWorker();
    expect(handlers["fetch"]).toBeUndefined();
    expect(readFileSync(join(root, "public/admin-sw.js"), "utf8")).not.toMatch(
      /caches\.|\.navigate\(|reload\(/,
    );
  });

  it("shows a push and opens only same-origin /admin links", async () => {
    const { handlers, shown, self, safeUrl } = runWorker();
    let done: Promise<unknown> = Promise.resolve();
    handlers["push"]!({
      data: {
        json: () => ({
          title: "Orders to pack",
          body: "3 waiting",
          tag: "notice-1",
          url: "/admin#orders",
        }),
      },
      waitUntil: (p: Promise<unknown>) => (done = p),
    });
    await done;
    expect(shown[0]!.title).toBe("Orders to pack");
    expect(safeUrl("https://evil.test/admin")).toBe("/admin");
    expect(safeUrl("/account")).toBe("/admin");
    handlers["notificationclick"]!({
      notification: { close: vi.fn(), data: { url: "/admin#orders" } },
      waitUntil: (p: Promise<unknown>) => (done = p),
    });
    await done;
    expect(self.clients.openWindow).toHaveBeenCalledWith("/admin#orders");
  });

  it("the storefront clean-up keeps the admin worker (mutation: without the check it would be removed)", async () => {
    expect(isAdminWorker("https://cannaplug012.co.za/admin")).toBe(true);
    expect(isAdminWorker("https://cannaplug012.co.za/")).toBe(false);
    const keep = vi.fn(async () => true);
    const drop = vi.fn(async () => true);
    const removed = await retireServiceWorkers(
      {
        serviceWorker: {
          getRegistrations: async () => [
            { scope: "https://cannaplug012.co.za/admin", unregister: keep },
            { scope: "https://cannaplug012.co.za/", unregister: drop },
          ],
        },
      } as never,
      { keys: async () => [], delete: vi.fn() } as never,
    );
    expect(removed).toBe(1);
    expect(keep).not.toHaveBeenCalled();
    expect(drop).toHaveBeenCalled();
  });

  it("the staff manifest is scoped to /admin and installable", () => {
    const m = JSON.parse(readFileSync(join(root, "public/admin.webmanifest"), "utf8"));
    expect(m.scope).toBe("/admin");
    expect(m.start_url.startsWith("/admin")).toBe(true);
    expect(m.display).toBe("standalone");
    expect(m.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);
    expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  });
});
