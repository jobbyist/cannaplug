// @vitest-environment happy-dom
import type { ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Panels and data are stubbed: this test is about the page around them (which look, which section, switching).
const { stub } = vi.hoisted(() => ({
  stub: (name: string) => () => <div data-testid={`panel-${name}`}>{name}</div>,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => ({ options: opts, ...opts }),
  Link: ({ children, to, ...p }: { children: React.ReactNode; to?: string }) => (
    <a href={to} {...p}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "thabo@cannaplug.test", user_metadata: { full_name: "Thabo M" } },
    loading: false,
    signOut: vi.fn(),
  }),
}));
vi.mock("@/lib/admin.functions", () => {
  const empty = async () => [];
  return {
    getAdminDashboardFn: async () => ({ stats: {} }),
    getMyStaffRoleFn: async () => "manager",
    getMyStaffAccessFn: async () => ({ role: "manager" }),
    getAdminOrderFn: async () => null,
    listAdminOrdersFn: empty,
    listAdminProductsFn: empty,
    listCustomersFn: empty,
    listFulfilmentQueueFn: empty,
    saveAdminProductFn: vi.fn(),
    deactivateAdminProductFn: vi.fn(),
    confirmOrderPaymentFn: vi.fn(),
    takeInStorePaymentFn: vi.fn(),
    transitionAdminOrderFn: vi.fn(),
    setOrderArchivedFn: vi.fn(),
  };
});
vi.mock("@/hooks/useAttentionCounts", () => ({
  useAttentionCounts: () => ({
    counts: { orders_to_pack: 2, id_checks: 1, low_stock: 0, variances: 0, eft_waiting: 0 },
  }),
}));
vi.mock("@/hooks/useStaffRoleSync", () => ({ useStaffRoleSync: () => undefined }));
vi.mock("@/hooks/useTeamNotifications", () => ({
  useTeamNotifications: () => ({
    all: [],
    feed: [],
    unread: 0,
    fresh: 0,
    loading: false,
    markRead: vi.fn(),
    reload: vi.fn(),
    now: 0,
  }),
}));
vi.mock("@/lib/store-scope", () => ({
  useStoreScope: () => ({
    stores: [{ id: "s1", name: "Main store" }],
    storeId: null,
    setStoreId: vi.fn(),
  }),
}));
vi.mock("@/lib/admin-sync", () => ({
  notifyAdminTabs: vi.fn(),
  sectionFromHash: (h: string, d = "overview") => (h ? h.slice(1) : d),
  useAdminTabSync: () => undefined,
}));
vi.mock("@/components/admin/pwa/useAdminPwa", () => ({
  useAdminPwa: () => ({
    mode: null,
    available: null,
    standalone: false,
    install: vi.fn(),
    snooze: vi.fn(),
  }),
  isStandalone: () => false,
}));
vi.mock("@/components/admin/pwa/useStaffPush", () => ({
  useStaffPush: () => ({
    state: "off",
    busy: false,
    error: null,
    turnOn: vi.fn(),
    turnOff: vi.fn(),
    test: vi.fn(),
  }),
}));
vi.mock("@/components/admin/overview/OverviewPanel", () => ({ OverviewPanel: stub("overview") }));
vi.mock("@/components/admin/overview/HomeOverview", () => ({
  HomeOverview: ({ needs }: { needs: React.ReactNode }) => (
    <>
      {needs}
      <div data-testid="panel-overview">overview</div>
    </>
  ),
}));
vi.mock("@/components/admin/pos/PosPanel", () => ({ PosPanel: stub("pos") }));
vi.mock("@/components/admin/orders/OrdersPanel", () => ({ OrdersPanel: stub("orders") }));
vi.mock("@/components/admin/NotificationsBell", () => ({
  NotificationsBell: () => <button type="button">Bell</button>,
}));
vi.mock("@/components/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/admin/AdminSearch", () => ({
  AdminSearch: () => <input aria-label="Search" />,
}));

import { Route } from "@/routes/admin";
const AdminPage = (Route as unknown as { options: { component: () => ReactElement } }).options
  .component;

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/admin");
});
afterEach(cleanup);

describe("admin page: new look and classic look", () => {
  it("opens in the new look with Home, and the manifest for the staff app is linked", async () => {
    render(<AdminPage />);
    await flush();
    await flush();
    expect(screen.getByRole("navigation", { name: "Admin" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/Thabo/);
    expect(screen.getByTestId("panel-overview")).toBeTruthy();
    expect(screen.getByText("Online orders to pack")).toBeTruthy();
    const head = (
      Route as unknown as { options: { head: () => { links: { href: string }[] } } }
    ).options.head();
    expect(head.links.map((l) => l.href)).toContain("/admin.webmanifest");
  });

  it("switches to classic and back, and remembers the choice", async () => {
    render(<AdminPage />);
    await flush();
    await flush();
    fireEvent.click(screen.getAllByRole("button", { name: /Switch to classic view/ })[0]!);
    await flush();
    expect(window.localStorage.getItem("cannaplug.admin.ui")).toBe("classic");
    expect(screen.queryByRole("navigation", { name: "Admin" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Try the new look/ }));
    await flush();
    expect(window.localStorage.getItem("cannaplug.admin.ui")).toBe("new");
    expect(screen.getByRole("navigation", { name: "Admin" })).toBeTruthy();
  });

  it("?ui=classic opens classic; a section address (#pos) opens the same panel in either look", async () => {
    window.history.replaceState(null, "", "/admin?ui=classic#pos");
    render(<AdminPage />);
    await flush();
    await flush();
    expect(screen.getByRole("button", { name: /Try the new look/ })).toBeTruthy();
    expect(screen.getByTestId("panel-pos")).toBeTruthy();
    cleanup();
    window.history.replaceState(null, "", "/admin?ui=new#pos");
    render(<AdminPage />);
    await flush();
    await flush();
    expect(screen.getByTestId("panel-pos")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Point of sale");
  });
});
