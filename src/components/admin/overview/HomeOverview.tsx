import { useState, type ReactNode } from "react";
import { ChevronRight, Radio } from "lucide-react";
import { StaffBadge } from "@/components/StaffBadge";
import { orderPill } from "@/components/admin/orders/orders-logic";
import { SalesFeed } from "@/components/admin/reports/LiveSales";
import { useSalesReport, type ReportLoader } from "@/components/admin/reports/useSalesReport";
import { Pill, StatStrip } from "@/components/admin/shell/kit";
import { CARD, shortWhen } from "@/components/admin/shell/look";
import type { AdminDashboard } from "@/lib/admin-data.server";
import { rand } from "@/lib/cart";
import { addDays, methodLabel, n, sastDay, type SalesReport } from "@/lib/sales-report-logic";
import { cn } from "@/lib/utils";

const compact = (v: number) => v.toLocaleString("en-ZA");
const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-ZA", { weekday: "short", timeZone: "UTC" });
/** Short amounts above the bars: R940, R1.2k, R14k. */
const short = (v: number) =>
  v < 1000 ? `R${Math.round(v)}` : `R${(v / 1000).toFixed(v < 9950 ? 1 : 0).replace(/\.0$/, "")}k`;
const sales = (count: number) => `${compact(count)} ${count === 1 ? "sale" : "sales"}`;

type Period = "today" | "week" | "month" | "all";
const PERIOD: Record<Period, [button: string, heading: string]> = {
  today: ["Today", "Sales today"],
  week: ["7 days", "Sales, last 7 days"],
  month: ["Month", "Sales this month"],
  all: ["All time", "Sales, all time"],
};

function Cell({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <div className="min-w-0 rounded-xl bg-white/10 px-3.5 py-3">
      <p className="text-xs text-[#CDE7D6]">{label}</p>
      <p className="mt-0.5 font-display text-lg font-bold leading-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-[#CDE7D6]">{hint}</p>}
    </div>
  );
}

function ReportNumbers({ r }: { r: SalesReport | null }) {
  if (!r)
    return (
      <p className="py-6 text-sm text-[#CDE7D6]" role="status">
        Loading sales…
      </p>
    );
  const tenders = Object.entries(r.pos_tenders).filter(([, v]) => n(v) !== 0);
  return (
    <>
      <p className="font-display text-[2rem] font-bold leading-tight sm:text-4xl">
        {rand(n(r.total))}
      </p>
      <p className="mt-1 text-sm text-[#CDE7D6]">
        {r.transactions
          ? `${sales(r.transactions)}, average ${rand(n(r.average_sale))}`
          : "No sales yet"}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Cell
          label="Till"
          value={rand(n(r.pos.net))}
          hint={`${sales(r.pos.count)}${n(r.pos.refunds) ? `, ${rand(n(r.pos.refunds))} refunded` : ""}`}
        />
        <Cell
          label="Online, paid"
          value={rand(n(r.online.total))}
          hint={`${compact(r.online.count)} ${r.online.count === 1 ? "order" : "orders"}${r.online.awaiting_count ? `, ${r.online.awaiting_count} awaiting payment` : ""}`}
        />
      </div>
      {tenders.length > 0 && (
        <dl
          aria-label="Till payments by method"
          className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm"
        >
          {tenders.map(([k, v]) => (
            <div key={k} className="flex gap-1.5">
              <dt className="text-[#CDE7D6]">{methodLabel(k)}</dt>
              <dd className="font-semibold">{rand(n(v))}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/** Loaded only when asked for, so Home does not fetch a month of sales every time it opens. */
function MonthNumbers({ today, load }: { today: string; load?: ReportLoader | undefined }) {
  const { report, error } = useSalesReport(`${today.slice(0, 8)}01`, today, load ? { load } : {});
  return error && !report ? (
    <p role="alert" className="py-4 text-sm">
      {error}
    </p>
  ) : (
    <ReportNumbers r={report} />
  );
}

/** One chart for the week: till and online stacked, today in full colour, the amount above each day. */
export function WeekBars({ daily, today }: { daily: SalesReport["daily"]; today: string }) {
  const days = daily.map((d) => ({
    day: d.day,
    label: weekday(d.day),
    pos: n(d.pos),
    online: n(d.online),
    total: n(d.pos) + n(d.online),
  }));
  const max = Math.max(...days.map((d) => d.total), 0);
  if (max <= 0)
    return (
      <p className="grid min-h-28 place-items-center text-center text-sm text-muted-foreground">
        No sales in the last 7 days.
      </p>
    );
  const pct = (v: number) => `${(Math.max(v, 0) / max) * 100}%`;
  return (
    <figure aria-label="Sales for the last 7 days">
      <ul className="flex h-48 gap-2 sm:gap-3">
        {days.map((d) => (
          <li
            key={d.day}
            className="flex min-w-0 flex-1 flex-col items-center"
            title={`${d.label}: ${rand(d.total)} (till ${rand(d.pos)}, online ${rand(d.online)})`}
          >
            <span className="sr-only">
              {d.label}: {rand(d.total)}, till {rand(d.pos)}, online {rand(d.online)}
            </span>
            <div
              aria-hidden
              className="flex min-h-0 w-full max-w-12 flex-1 flex-col justify-end text-center"
            >
              <span className="mb-1 whitespace-nowrap text-[0.68rem] text-muted-foreground">
                {d.total > 0 ? short(d.total) : ""}
              </span>
              <div
                className="flex min-h-0 shrink flex-col justify-end overflow-hidden rounded-t-lg"
                style={{ height: pct(d.total) }}
              >
                <div
                  className="bg-[#D4AF37]"
                  style={{
                    height: `${d.total > 0 ? (Math.max(d.online, 0) / d.total) * 100 : 0}%`,
                  }}
                />
                <div
                  className={cn(
                    "flex-1",
                    d.day === today ? "bg-[var(--chart-till)]" : "bg-[var(--chart-till)]/45",
                  )}
                />
              </div>
              <div className="h-px w-full shrink-0 bg-border" />
            </div>
            <span
              aria-hidden
              className={cn(
                "mt-2 text-xs",
                d.day === today ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {d.day === today ? "Today" : d.label}
            </span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <i aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-till)]" /> Till
        </span>
        <span className="flex items-center gap-1.5">
          <i aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[#D4AF37]" /> Online
        </span>
      </figcaption>
    </figure>
  );
}

function Card({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string;
  hint?: string | undefined;
  action?: { label: string; onClick: () => void } | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn(CARD, "min-w-0 p-4 sm:p-5", className)}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="-my-2 -mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-muted"
          >
            {action.label} <ChevronRight size={15} aria-hidden />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-4 text-sm text-muted-foreground">{children}</p>
);

/**
 * Home in the new look (approved board 1): today's money first, then what needs a person, one week chart, the latest
 * sales, and the slower-moving numbers last. Same data as the classic Overview, each number shown once.
 */
export function HomeOverview({
  dashboard,
  canSeeMoney,
  needs,
  onViewOrders,
  onSelectOrder,
  onViewReports,
  load,
}: {
  /** Loads after the sales card, which has its own live numbers. */
  dashboard: AdminDashboard | null;
  /** Managers and admins: month and all-time money. */
  canSeeMoney: boolean;
  /** Needs attention and quick actions. */
  needs: ReactNode;
  onViewOrders: () => void;
  onSelectOrder: (id: string) => void;
  onViewReports?: (() => void) | undefined;
  load?: ReportLoader | undefined;
}) {
  const [period, setPeriod] = useState<Period>("today");
  const [allActivity, setAllActivity] = useState(false);
  const today = sastDay();
  const opts = load ? { load } : {};
  const live = useSalesReport(today, today, opts);
  const week = useSalesReport(addDays(today, -6), today, opts);
  const periods: Period[] = canSeeMoney ? ["today", "week", "month", "all"] : ["today", "week"];
  const daily = week.report?.daily ?? [];
  const weekTotal = daily.reduce((s, d) => s + n(d.pos) + n(d.online), 0);
  const report = onViewReports && { label: "Full report", onClick: onViewReports };
  const all = dashboard?.stats.revenue.allTime;

  return (
    <>
      <section
        aria-label={PERIOD[period][1]}
        className="rounded-2xl bg-[#0B3D20] p-4 text-white sm:p-5 dark:border dark:border-white/10"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div>
            <h2 className="text-sm font-medium text-[#CDE7D6]">{PERIOD[period][1]}</h2>
            <p role="status" className="mt-0.5 flex items-center gap-1.5 text-xs text-[#CDE7D6]">
              <Radio size={12} aria-hidden className={live.connected ? "text-[#7BE29B]" : ""} />
              {live.connected ? "Live" : "Auto-refresh"}
              {live.updatedAt &&
                `, updated ${live.updatedAt.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}`}
            </p>
          </div>
          <div
            role="group"
            aria-label="Period"
            className="flex w-full gap-1 rounded-xl bg-white/10 p-1 sm:w-auto"
          >
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={p === period}
                onClick={() => setPeriod(p)}
                className={cn(
                  "h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-[0.82rem] font-semibold sm:h-9 sm:flex-none",
                  p === period ? "bg-white text-[#0B3D20]" : "text-white hover:bg-white/10",
                )}
              >
                {PERIOD[p][0]}
              </button>
            ))}
          </div>
        </div>
        {live.error && !live.report && period === "today" ? (
          <p role="alert" className="py-4 text-sm">
            {live.error}
          </p>
        ) : period === "today" ? (
          <ReportNumbers r={live.report} />
        ) : period === "week" ? (
          week.error && !week.report ? (
            <p role="alert" className="py-4 text-sm">
              {week.error}
            </p>
          ) : (
            <ReportNumbers r={week.report} />
          )
        ) : period === "month" ? (
          <MonthNumbers today={today} load={load} />
        ) : all && dashboard ? (
          <>
            <p className="font-display text-[2rem] font-bold leading-tight sm:text-4xl">
              {rand(all.total)}
            </p>
            <p className="mt-1 text-sm text-[#CDE7D6]">{sales(dashboard.stats.totalSales)}</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Cell label="Till" value={rand(all.pos)} hint={sales(dashboard.stats.tillSales)} />
              <Cell
                label="Online, paid"
                value={rand(all.online)}
                hint={`${compact(dashboard.stats.paidOnline)} orders`}
              />
            </div>
          </>
        ) : (
          <ReportNumbers r={null} />
        )}
      </section>

      {needs}

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-5">
        <Card title="Last 7 days" action={report || undefined} className="@4xl:col-span-3">
          {week.report ? (
            <>
              {weekTotal > 0 && (
                <p className="mb-3 font-display text-xl font-bold">{rand(weekTotal)}</p>
              )}
              <WeekBars daily={daily} today={today} />
            </>
          ) : (
            <Empty>{week.error ?? "Loading…"}</Empty>
          )}
        </Card>
        <Card title="Latest sales" className="@4xl:col-span-2">
          {!live.report ? (
            <Empty>{live.error ?? "Loading…"}</Empty>
          ) : live.report.recent.length === 0 ? (
            <Empty>No sales yet today.</Empty>
          ) : (
            <div className="max-h-80 overflow-y-auto pr-1 [&_ul]:text-sm">
              <SalesFeed report={live.report} />
            </div>
          )}
        </Card>
      </div>

      {dashboard && (
        <>
          <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-5">
            <Card
              title="Recent online orders"
              action={{ label: "View all", onClick: onViewOrders }}
              className="@4xl:col-span-3"
            >
              {dashboard.recentOrders.length === 0 ? (
                <Empty>No online orders yet.</Empty>
              ) : (
                <ul>
                  {dashboard.recentOrders.map((o) => {
                    const pill = orderPill(o.status, o.payment_method);
                    return (
                      <li key={o.id} className="border-t border-border first:border-t-0">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(o.id)}
                          className="flex min-h-14 w-full items-center gap-3 py-2 text-left text-sm hover:text-primary"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 font-semibold">
                              <span className="truncate">{o.customer_name ?? "Guest"}</span>
                              {o.staff_purchase && <StaffBadge />}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {o.order_number}, {shortWhen(o.created_at)}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <span className="font-semibold">{rand(o.total_rand)}</span>
                            <Pill tone={pill.tone}>{pill.label}</Pill>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <Card
              title="Best sellers"
              hint="Last 30 days, online and till together"
              className="@4xl:col-span-2"
            >
              {dashboard.topProducts.length === 0 ? (
                <Empty>No sales yet.</Empty>
              ) : (
                <ol>
                  {dashboard.topProducts.map((p, i) => (
                    <li
                      key={p.name}
                      className="flex items-center gap-3 border-t border-border py-2.5 text-sm first:border-t-0"
                    >
                      <span className="w-4 text-center font-semibold text-primary">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="shrink-0 text-muted-foreground">{compact(p.sold)} sold</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <StatStrip
            label="Shop totals"
            items={[
              { label: "Members", value: compact(dashboard.stats.totalCustomers) },
              {
                label: "Sales to date",
                value: compact(dashboard.stats.totalSales),
                hint: "Online and till",
              },
            ]}
          />

          <section aria-label="Basket reminders">
            <h2 className="font-semibold">Basket reminders</h2>
            <p className="mb-2 mt-0.5 text-xs text-muted-foreground">
              Last {dashboard.cartRecovery.days} days. Orders are paid orders within 7 days of the
              first email.
            </p>
            <StatStrip
              label="Basket reminder results"
              items={[
                { label: "Baskets saved", value: compact(dashboard.cartRecovery.basketsSaved) },
                { label: "First reminders", value: compact(dashboard.cartRecovery.firstEmails) },
                { label: "Second reminders", value: compact(dashboard.cartRecovery.secondEmails) },
                { label: "Unsubscribed", value: compact(dashboard.cartRecovery.unsubscribed) },
                {
                  label: "Ordered after",
                  value: compact(dashboard.cartRecovery.recoveredOrders),
                  ...(canSeeMoney
                    ? { hint: `${rand(dashboard.cartRecovery.recoveredRand)} in orders` }
                    : {}),
                },
              ]}
            />
          </section>

          <Card title="Recent activity">
            {dashboard.activity.length === 0 ? (
              <Empty>Nothing yet.</Empty>
            ) : (
              <>
                <ul className="text-sm">
                  {dashboard.activity.slice(0, allActivity ? undefined : 5).map((a, i) => (
                    <li
                      key={`${i}-${a.label}-${a.time}`}
                      className="flex justify-between gap-3 border-t border-border py-2.5 first:border-t-0"
                    >
                      <span className="min-w-0">{a.label}</span>
                      <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                        {a.time}
                      </span>
                    </li>
                  ))}
                </ul>
                {!allActivity && dashboard.activity.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setAllActivity(true)}
                    className="mt-1 min-h-11 text-sm font-semibold text-primary"
                  >
                    Show {dashboard.activity.length - 5} more
                  </button>
                )}
              </>
            )}
          </Card>
        </>
      )}
    </>
  );
}
