// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PanelHead, Pill, StatStrip } from "@/components/admin/shell/kit";
import { AdminLook, shortWhen } from "@/components/admin/shell/look";
import { OrdersPanel } from "@/components/admin/orders/OrdersPanel";
import {
  nextLabel,
  orderPill,
  orderStage,
  payLabel,
  stepsDone,
} from "@/components/admin/orders/orders-logic";

vi.mock("@/lib/admin.functions", () => ({}));
afterEach(cleanup);

/** The new shell: a slot for the one-line summary, one for the main actions, then the panel. */
function NewLook({ children }: { children: ReactNode }) {
  const [line, setLine] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <>
      <div data-testid="line" ref={setLine} />
      <div data-testid="actions" ref={setActions} />
      <AdminLook.Provider value={{ line, actions }}>{children}</AdminLook.Provider>
    </>
  );
}

const STATUSES = [
  "awaiting_payment",
  "confirmed",
  "packing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
] as const;
const order = (n: number, status: string, method = "collection") =>
  ({
    id: `o${n}`,
    order_number: `CP-${n}`,
    customer_name: `Member ${n}`,
    status,
    payment_method: "card",
    delivery_method: method,
    total_rand: 100 * n,
    created_at: "2026-12-27T08:12:00Z",
    staff_purchase: false,
    items: [{ id: `i${n}`, product_name: "Gelato", quantity: 2, unit_price_rand: 50 }],
    delivery_fee_rand: 0,
    staff_discount_rand: 0,
    loyalty_discount_rand: 0,
  }) as never;
const base = {
  onConfirmPayment: vi.fn(),
  onTransition: vi.fn().mockResolvedValue(undefined),
  onSelect: vi.fn(),
};

describe("order wording and stages", () => {
  it("puts every status in exactly one filter, with words staff use", () => {
    expect(STATUSES.map(orderStage)).toEqual([
      "confirm",
      "pack",
      "pack",
      "ready",
      "ready",
      "completed",
      "cancelled",
    ]);
    expect(orderPill("confirmed")).toEqual({ tone: "amber", label: "To pack" });
    expect(orderPill("awaiting_payment", "eft").label).toBe("EFT to confirm");
    expect(payLabel("in_store")).toBe("Pay in store");
    expect(STATUSES.map(stepsDone)).toEqual([0, 1, 2, 3, 3, 4, 0]);
    expect(nextLabel("completed", "collection")).toBe("Mark as collected");
    expect(nextLabel("completed", "delivery")).toBe("Mark as delivered");
  });
  it("shows dates in South African time", () => {
    const now = new Date("2026-12-27T12:00:00Z");
    expect(shortWhen("2026-12-27T08:12:00Z", now)).toBe("Today 10:12");
    expect(shortWhen("2026-12-26T22:30:00Z", now)).toBe("Today 00:30");
    expect(shortWhen("2026-12-26T15:40:00Z", now)).toBe("Yesterday 17:40");
  });
});

describe("orders in the redesigned admin", () => {
  const orders = [order(1, "confirmed"), order(2, "ready"), order(3, "completed")];
  it("filters by stage, summarises what is waiting, and opens an order", async () => {
    const onSelect = vi.fn();
    render(
      <NewLook>
        <OrdersPanel {...base} onSelect={onSelect} orders={orders as never} selected={null} />
      </NewLook>,
    );
    expect(screen.getByTestId("line").textContent).toBe("1 to pack, 1 ready");
    await userEvent.click(
      within(screen.getByRole("group", { name: "Filter orders" })).getByRole("button", {
        name: /^To pack/,
      }),
    );
    const table = screen.getByRole("table");
    expect(within(table).getByText("CP-1")).toBeTruthy();
    expect(within(table).queryByText("CP-2")).toBeNull();
    await userEvent.click(within(table).getByText("CP-1"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("o1");
  });
  it("offers the next step as one button, with cancelling separate", async () => {
    const onTransition = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <NewLook>
        <OrdersPanel
          {...base}
          onTransition={onTransition}
          onClose={onClose}
          orders={orders as never}
          selected={orders[0]!}
        />
      </NewLook>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Start packing" }));
    expect(onTransition).toHaveBeenLastCalledWith("o1", "packing");
    await userEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    expect(onTransition).toHaveBeenLastCalledWith("o1", "cancelled");
    await userEvent.click(screen.getByRole("button", { name: "Close order" }));
    expect(onClose).toHaveBeenCalled();
  });
  it("leaves the classic look as it was", () => {
    render(<OrdersPanel {...base} orders={orders as never} selected={orders[0]!} />);
    expect(screen.getByRole("heading", { name: "Orders" })).toBeTruthy();
    expect(screen.getByText("Next fulfilment steps")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start packing" })).toBeNull();
  });
});

describe("shared parts", () => {
  it("a panel's heading line and actions go to the shell, and nowhere in classic", () => {
    const head = (
      <PanelHead line="Two waiting">
        <button>Add</button>
      </PanelHead>
    );
    const { unmount } = render(<NewLook>{head}</NewLook>);
    expect(screen.getByTestId("line").textContent).toBe("Two waiting");
    expect(within(screen.getByTestId("actions")).getByRole("button")).toBeTruthy();
    unmount();
    const { container } = render(head);
    expect(container.innerHTML).toBe("");
  });
  it("statuses use words, and a filtering number is a button that says if it is on", () => {
    render(
      <>
        <Pill tone="red">Out of stock</Pill>
        <StatStrip
          label="Stock"
          items={[
            { label: "Low", value: 2, active: true, onClick: () => undefined },
            { label: "Cost", value: "R10" },
          ]}
        />
      </>,
    );
    expect(screen.getByText("Out of stock")).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });
});
