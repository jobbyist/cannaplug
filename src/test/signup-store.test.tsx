// @vitest-environment happy-dom
import type { ComponentType } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  signUp: vi.fn(async (_: { options: { data: Record<string, unknown> } }) => ({
    data: { session: {} },
    error: null,
  })),
  stores: vi.fn(async () => [] as { code: string; name: string; address: null }[]),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp: m.signUp } } }));
vi.mock("@/lib/stores.functions", () => ({ listPublicStoresFn: m.stores }));
vi.mock("@/lib/id-credits.functions", () => ({ idCreditsOpenFn: async () => true }));
vi.mock("@/lib/rewards.functions", () => ({
  checkReferralCodeFn: vi.fn(),
  checkUsernameFn: vi.fn(),
}));
vi.mock("@/components/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/account/DateOfBirthField", () => ({
  DateOfBirthField: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange("1990-01-01")}>
      Set birthday
    </button>
  ),
}));

import { Route } from "@/routes/account";

const two = [
  { code: "pta-central", name: "Pretoria Central", address: null },
  { code: "mamelodi", name: "Mamelodi", address: null },
];
const Page = (Route as unknown as { options: { component: ComponentType } }).options.component;
const open = (search: string) => {
  window.history.replaceState(null, "", `/account${search}`);
  render(<Page />);
};
const fill = () => {
  const set = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  set("Name", "Rae");
  set("Surname", "Hearsal");
  set("Email address", "rae@example.com");
  set("Phone number", "082 123 4567");
  set("ID / passport number", "AB123456");
  set("Password", "secret-1");
  fireEvent.click(screen.getByText("Set birthday"));
};
const submit = () => fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
const sent = () => m.signUp.mock.calls[0]![0].options.data["signup_store"];

beforeEach(() => {
  m.signUp.mockClear();
  m.stores.mockResolvedValue(two);
});
afterEach(() => cleanup());

describe("choosing a store at sign-up", () => {
  it("asks for the store, will not guess it, and sends the one chosen", async () => {
    open("?mode=signup");
    const store = (await screen.findByLabelText("Your store")) as HTMLSelectElement;
    expect(store.value).toBe("");
    fill();
    submit();
    expect(await screen.findByText("Choose your store.")).toBeTruthy();
    expect(m.signUp).not.toHaveBeenCalled();
    fireEvent.change(store, { target: { value: "mamelodi" } });
    submit();
    await waitFor(() => expect(m.signUp).toHaveBeenCalledTimes(1));
    expect(sent()).toBe("mamelodi");
  });

  it("a store's own link opens sign-up with that store filled in", async () => {
    open("?store=mamelodi");
    const store = (await screen.findByLabelText("Your store")) as HTMLSelectElement;
    await waitFor(() => expect(store.value).toBe("mamelodi"));
  });

  it("a link to an unknown store leaves the choice open", async () => {
    open("?store=nowhere");
    expect(((await screen.findByLabelText("Your store")) as HTMLSelectElement).value).toBe("");
  });

  it.each([
    ["only one store is open", async () => two.slice(0, 1)],
    [
      "the store list cannot load",
      async () => {
        throw new Error("offline");
      },
    ],
  ])("still signs up when %s", async (_name, list) => {
    m.stores.mockImplementation(list);
    open("?mode=signup");
    fill();
    submit();
    await waitFor(() => expect(m.signUp).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Your store")).toBeNull();
    expect(sent()).toBeUndefined();
  });
});
