import type { ReactNode } from "react";
import { Boxes, ChevronRight, Gift, Plus, Wallet, type LucideIcon } from "lucide-react";
import { greeting } from "@/lib/admin-ui";

export type AttentionItem = {
  tab: string;
  count: number;
  label: string;
  tone: "amber" | "red" | "blue";
};

const TONE: Record<AttentionItem["tone"], string> = {
  amber: "bg-[#FEF3E2] text-[#8A5200] dark:bg-amber-400/15 dark:text-amber-300",
  red: "bg-[#FDECEC] text-[#9F1D14] dark:bg-red-400/15 dark:text-red-300",
  blue: "bg-[#E8F0FE] text-[#1D4ED8] dark:bg-blue-400/15 dark:text-blue-300",
};

/**
 * Home in the new look: greeting, the sales card, what needs a person now, quick actions, then the rest of the
 * overview (HomeOverview). Counts come from the live attention counts the sidebar badges use.
 */
export function AdminHome({
  name,
  storeName,
  attention,
  actions,
  onOpen,
  hrefFor,
  alerts,
  children,
  overview,
}: {
  name: string;
  storeName: string | null;
  attention: AttentionItem[];
  actions: { tab: string; label: string; icon: "sale" | "points" | "stock" | "cashup" }[];
  onOpen: (tab: string) => void;
  hrefFor: (tab: string) => string;
  alerts: ReactNode;
  children?: ReactNode;
  /** Lays out the sales around what is waiting: money first, then this, then the rest. */
  overview?: (needs: ReactNode) => ReactNode;
}) {
  const ICON: Record<string, [LucideIcon, string]> = {
    sale: [Plus, "bg-primary text-primary-foreground"],
    points: [Gift, "bg-[#FBF3D8] text-[#6B5000] dark:bg-amber-300/15 dark:text-amber-200"],
    stock: [Boxes, "bg-primary/10 text-primary"],
    cashup: [Wallet, "bg-[#E8F0FE] text-[#1D4ED8] dark:bg-blue-400/15 dark:text-blue-300"],
  };
  const today = new Date().toLocaleDateString("en-ZA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Johannesburg",
  });
  const hour = Number(
    new Date().toLocaleString("en-ZA", {
      hour: "numeric",
      hour12: false,
      timeZone: "Africa/Johannesburg",
    }),
  );
  const open = (e: React.MouseEvent, tab: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onOpen(tab);
  };
  const waiting = attention.filter((a) => a.count > 0);

  const needs = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="needs-attention"
        className="rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="needs-attention" className="mb-2 font-semibold">
          Needs attention
        </h2>
        {waiting.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">Nothing waiting. All caught up.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2.5 sm:block">
            {waiting.map((a) => (
              <li
                key={a.tab + a.label}
                className="last:odd:col-span-2 sm:border-t sm:border-border sm:first:border-t-0"
              >
                <a
                  href={hrefFor(a.tab)}
                  onClick={(e) => open(e, a.tab)}
                  className="flex h-full min-h-12 flex-col items-start gap-2 rounded-xl border border-border p-3 hover:text-primary sm:flex-row sm:items-center sm:gap-3 sm:rounded-none sm:border-0 sm:p-0 sm:py-2"
                >
                  <span
                    className={`grid h-9 min-w-9 place-items-center rounded-xl px-2 text-sm font-bold ${TONE[a.tone]}`}
                  >
                    {a.count}
                  </span>
                  <span className="flex-1 text-sm">{a.label}</span>
                  <ChevronRight
                    size={16}
                    className="hidden text-muted-foreground sm:block"
                    aria-hidden
                  />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {actions.length > 0 && (
        <section
          aria-labelledby="quick-actions"
          className="rounded-2xl border border-border bg-card p-4 sm:p-5"
        >
          <h2 id="quick-actions" className="mb-3 font-semibold">
            Quick actions
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {actions.map((a) => {
              const [Icon, tone] = ICON[a.icon]!;
              return (
                <a
                  key={a.label}
                  href={hrefFor(a.tab)}
                  onClick={(e) => open(e, a.tab)}
                  className="flex min-h-[5.5rem] flex-col justify-between gap-2 rounded-xl border border-border bg-[#F8FAF8] p-3 dark:bg-muted text-sm font-semibold hover:border-primary"
                >
                  <span className={`grid h-9 w-9 place-items-center rounded-lg ${tone}`}>
                    <Icon size={18} aria-hidden />
                  </span>
                  {a.label}
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-primary sm:text-[1.75rem]">
          {greeting(hour)}
          {name ? `, ${name}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {today}
          {storeName ? ` · ${storeName}` : ""}
        </p>
      </div>

      {overview ? (
        overview(
          <>
            {needs}
            {alerts}
          </>,
        )
      ) : (
        <>
          {alerts}
          {needs}
        </>
      )}
      {children}
    </div>
  );
}
