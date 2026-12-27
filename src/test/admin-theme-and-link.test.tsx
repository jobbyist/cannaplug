// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  role: null as string | null,
  calls: 0,
  fail: false,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/lib/admin.functions", () => ({
  getMyStaffAccessFn: async () => {
    state.calls++;
    if (state.fail) throw new Error("offline");
    return { role: state.role };
  },
}));
import { useStaffLink } from "@/hooks/useStaffLink";

function Probe() {
  return <p>{useStaffLink() ? "link" : "no link"}</p>;
}

describe("the shop's link to admin", () => {
  afterEach(cleanup);
  beforeEach(() => {
    window.sessionStorage.clear();
    Object.assign(state, { user: null, role: null, calls: 0, fail: false });
  });

  it("never asks the server for a visitor who is not signed in", () => {
    render(<Probe />);
    expect(screen.getByText("no link")).toBeTruthy();
    expect(state.calls).toBe(0);
  });

  it("shows for staff and stays hidden for a customer", async () => {
    Object.assign(state, { user: { id: "s" }, role: "budtender" });
    const { unmount } = render(<Probe />);
    expect(await screen.findByText("link")).toBeTruthy();
    unmount();
    Object.assign(state, { user: { id: "c" }, role: null });
    render(<Probe />);
    await waitFor(() => expect(state.calls).toBe(2));
    expect(screen.getByText("no link")).toBeTruthy();
  });

  it("asks once, then remembers the answer for that person only", async () => {
    Object.assign(state, { user: { id: "s" }, role: "admin" });
    const first = render(<Probe />);
    await screen.findByText("link");
    first.unmount();
    const again = render(<Probe />);
    await screen.findByText("link");
    expect(state.calls).toBe(1);
    again.unmount();
    Object.assign(state, { user: { id: "other" }, role: null });
    render(<Probe />);
    await waitFor(() => expect(state.calls).toBe(2));
    expect(screen.getByText("no link")).toBeTruthy();
  });

  it("stays hidden when the check fails", async () => {
    Object.assign(state, { user: { id: "s" }, role: "admin", fail: true });
    render(<Probe />);
    await waitFor(() => expect(state.calls).toBe(1));
    expect(screen.getByText("no link")).toBeTruthy();
  });
});

describe("new admin look in dark mode", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("every fixed light surface in the shell has a dark version", () => {
    for (const f of ["AdminShell", "AdminHome"]) {
      const src = read(`src/components/admin/shell/${f}.tsx`);
      for (const line of src.split("\n").filter((l) => /bg-\[#(F|E)[0-9A-F]{5}\]/.test(l)))
        expect(line).toContain("dark:bg-");
    }
  });
  it("has a light/dark switch in the top bar", () => {
    expect(read("src/components/admin/shell/AdminShell.tsx")).toContain("<ThemeToggle");
  });
});
