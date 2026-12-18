// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
}));

import { AdminShell } from "@/components/admin/shell/AdminShell";
import { AdminHome } from "@/components/admin/shell/AdminHome";
import { canSee } from "@/lib/admin-nav";
import { visibleGroups } from "@/lib/admin-ui";

afterEach(cleanup);

const shell = (over: Partial<Parameters<typeof AdminShell>[0]> = {}) => {
  const onSelect = vi.fn();
  const onClassic = vi.fn();
  render(
    <AdminShell
      groups={visibleGroups((t) => canSee("manager", t), { orders: 3 })}
      active="orders"
      onSelect={onSelect}
      hrefFor={(id) => (id === "overview" ? "/admin" : `/admin#${id}`)}
      logo="/logo.png"
      search={<input aria-label="Search" />}
      storeSwitcher={null}
      bell={<button type="button">Bell</button>}
      install={null}
      user={{ name: "Thabo", roleLabel: "Manager", onSignOut: vi.fn() }}
      onClassic={onClassic}
      canSell
      {...over}
    >
      <p>Panel content</p>
    </AdminShell>,
  );
  return { onSelect, onClassic };
};

describe("new admin shell", () => {
  it("shows the grouped menu with the active group open, real links and badges", () => {
    shell();
    const nav = screen.getByRole("navigation", { name: "Admin" });
    const link = within(nav).getByRole("link", { name: /Online orders/ });
    expect(link.getAttribute("href")).toBe("/admin#orders");
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByText("3")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Online orders");
    expect(screen.getByText("Panel content")).toBeTruthy();
  });

  it("opening another group goes to its first section", () => {
    const { onSelect } = shell();
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Admin" })).getByRole("button", {
        name: /Catalogue/,
      }),
    );
    expect(onSelect).toHaveBeenCalledWith("products");
  });

  it("phone bar: New sale, and More opens the full menu with the classic switch", () => {
    const { onSelect, onClassic } = shell();
    const bar = screen.getByRole("navigation", { name: "Admin quick menu" });
    fireEvent.click(within(bar).getByRole("link", { name: "New sale" }));
    expect(onSelect).toHaveBeenCalledWith("pos");
    fireEvent.click(within(bar).getByRole("button", { name: /More/ }));
    const sheet = screen.getByRole("dialog", { name: "Admin menu" });
    fireEvent.click(within(sheet).getByRole("button", { name: /Switch to classic view/ }));
    expect(onClassic).toHaveBeenCalled();
  });

  it("hides New sale for someone who cannot use the till", () => {
    shell({ canSell: false });
    expect(screen.queryByRole("link", { name: "New sale" })).toBeNull();
  });

  it("Home lists only what is waiting, and quick actions open their sections", () => {
    const onOpen = vi.fn();
    render(
      <AdminHome
        name="Thabo"
        storeName="Main store"
        attention={[
          { tab: "orders", count: 2, label: "Online orders to pack", tone: "amber" },
          { tab: "inventory", count: 0, label: "Products running low", tone: "red" },
        ]}
        actions={[{ tab: "pos", label: "New sale", icon: "sale" }]}
        onOpen={onOpen}
        hrefFor={(id) => `/admin#${id}`}
        alerts={null}
      >
        <p>Overview</p>
      </AdminHome>,
    );
    expect(screen.getByText("Online orders to pack")).toBeTruthy();
    expect(screen.queryByText("Products running low")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /New sale/ }));
    expect(onOpen).toHaveBeenCalledWith("pos");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/, Thabo$/);
  });
});
