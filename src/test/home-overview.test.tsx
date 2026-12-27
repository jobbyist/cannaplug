// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: { channel: () => channel, removeChannel: () => undefined } };
});
vi.mock("@/lib/sales-report.functions", () => ({ getSalesReportFn: vi.fn() }));

import { HomeOverview, WeekBars } from "@/components/admin/overview/HomeOverview";
import type { AdminDashboard } from "@/lib/admin-data.server";
import { addDays, sastDay, type SalesReport } from "@/lib/sales-report-logic";

const today = sastDay();
const report = (from: string, to: string, total: number) =>
  ({
    from,
    to,
    total,
    transactions: total ? 4 : 0,
    average_sale: total / 4,
    pos: { count: 3, net: total - 100, refunds: 20 },
    online: { count: 1, total: 100, awaiting_count: 2 },
    pos_tenders: total ? { cash: 200, card: 0 } : {},
    daily: Array.from({ length: 7 }, (_, i) => ({
      day: addDays(today, i - 6),
      pos: total ? 50 : 0,
      online: total ? 10 : 0,
    })),
    recent: total
      ? [
          {
            channel: "pos",
            ref: "POS-1",
            amount: 80,
            status: "completed",
            at: new Date().toISOString(),
            method: "cash",
          },
        ]
      : [],
  }) as unknown as SalesReport;
const loader = (empty = false) =>
  vi.fn(async (from: string, to: string) =>
    report(from, to, empty ? 0 : from === to ? 400 : from === addDays(today, -6) ? 2800 : 9000),
  );
const dashboard = {
  stats: {
    revenue: { allTime: { total: 50000, pos: 40000, online: 10000 } },
    totalSales: 321,
    paidOnline: 21,
    tillSales: 300,
    inventoryAlerts: 3,
    totalCustomers: 1234,
  },
  salesOverview: [],
  topProducts: [{ name: "Blue Gelato", sold: 12, revenue: 600 }],
  recentOrders: [
    {
      id: "o1",
      order_number: "CP-1",
      customer_name: "Thandi",
      status: "confirmed",
      payment_method: "payfast",
      total_rand: 250,
      created_at: new Date().toISOString(),
    },
  ],
  inventory: [],
  activity: Array.from({ length: 7 }, (_, i) => ({ label: `Event ${i}`, time: `10:0${i}` })),
  cartRecovery: {
    days: 30,
    basketsSaved: 1,
    firstEmails: 1,
    secondEmails: 0,
    unsubscribed: 0,
    recoveredOrders: 1,
    recoveredRand: 777,
  },
} as unknown as AdminDashboard;

const home = (o: Partial<Parameters<typeof HomeOverview>[0]> = {}) => {
  const props = {
    dashboard,
    canSeeMoney: true,
    needs: <p>Needs attention</p>,
    onViewOrders: vi.fn(),
    onSelectOrder: vi.fn(),
    load: loader(),
    ...o,
  };
  render(<HomeOverview {...props} />);
  return props;
};
afterEach(() => cleanup());

describe("Home in the new look", () => {
  it("shows one weekly chart, and today's sales before anything else", async () => {
    home();
    await screen.findByText("R400");
    expect(await screen.findAllByLabelText("Sales for the last 7 days")).toHaveLength(1);
    const card = screen.getByRole("region", { name: "Sales today" });
    expect(card.textContent).toMatch(/4 sales, average R100/);
    expect(card.textContent).toMatch(/R20 refunded/);
    expect(card.textContent).toMatch(/2 awaiting payment/);
    expect(within(card).getByLabelText("Till payments by method").textContent).toBe("CashR200");
    expect(
      card.compareDocumentPosition(screen.getByText("Needs attention")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("switches to 7 days, the month and all time; the month loads only when asked for", async () => {
    const user = userEvent.setup();
    const { load } = home();
    await screen.findByText("R400");
    const monthStart = `${today.slice(0, 8)}01`;
    const months = () =>
      vi
        .mocked(load!)
        .mock.calls.filter(
          ([f, t]) => f === monthStart && t === today && f !== t && f !== addDays(today, -6),
        ).length;
    expect(months()).toBe(0);
    await user.click(screen.getByRole("button", { name: "7 days" }));
    expect(screen.getByRole("region", { name: "Sales, last 7 days" }).textContent).toMatch(
      /R2\s?800/,
    );
    await user.click(screen.getByRole("button", { name: "All time" }));
    expect(screen.getByRole("region", { name: "Sales, all time" }).textContent).toMatch(
      /R50\s?000321 sales/,
    );
    await user.click(screen.getByRole("button", { name: "Month" }));
    await waitFor(() => expect(load).toHaveBeenCalledWith(monthStart, today, null));
  });

  it("keeps month, all-time and reminder money away from budtenders", async () => {
    home({ canSeeMoney: false });
    await screen.findByText("R400");
    expect(screen.queryByRole("button", { name: "Month" })).toBeNull();
    expect(screen.queryByRole("button", { name: "All time" })).toBeNull();
    expect(screen.queryByText(/R777/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Full report/ })).toBeNull();
    expect(screen.getByText("Blue Gelato")).toBeTruthy();
  });

  it("a store with no sales gets plain words instead of empty charts", async () => {
    home({ load: loader(true) });
    expect(await screen.findByText("No sales in the last 7 days.")).toBeTruthy();
    expect(screen.getByText("No sales yet today.")).toBeTruthy();
    expect(screen.queryByLabelText("Sales for the last 7 days")).toBeNull();
  });

  it("opens an order, the reports, and the rest of the activity", async () => {
    const user = userEvent.setup();
    const onViewReports = vi.fn();
    const p = home({ onViewReports });
    await user.click(screen.getByRole("button", { name: /Thandi/ }));
    expect(p.onSelectOrder).toHaveBeenCalledWith("o1");
    await user.click(screen.getByRole("button", { name: /Full report/ }));
    expect(onViewReports).toHaveBeenCalled();
    expect(screen.queryByText("Event 6")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show 2 more" }));
    expect(screen.getByText("Event 6")).toBeTruthy();
  });

  it("the chart survives a day with more refunds than sales", () => {
    const { container } = render(
      <WeekBars
        today={today}
        daily={[
          { day: addDays(today, -1), pos: -50, online: 0 },
          { day: today, pos: 100, online: 0 },
        ]}
      />,
    );
    for (const el of container.querySelectorAll<HTMLElement>("[style]"))
      expect(el.style.height).toMatch(/^(100|\d{1,2}(\.\d+)?)%$/);
  });
});
