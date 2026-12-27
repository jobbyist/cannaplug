import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * Parts for the redesigned tabs (approved 27 Dec 2026). Both admin looks draw the same panels: a panel asks
 * useNewLook() and lays itself out accordingly, so the classic look (and every handler) stays exactly as it was.
 */
export type LookSlots = { line: HTMLElement | null; actions: HTMLElement | null };
export const AdminLook = createContext<LookSlots | null>(null);
export const useNewLook = () => useContext(AdminLook) !== null;

/** The one line that matters under the tab's title, and the tab's main actions on the right of it. */
export function PanelHead({ line, children }: { line?: ReactNode; children?: ReactNode }) {
  const slots = useContext(AdminLook);
  if (!slots) return null;
  return (
    <>
      {line && slots.line && createPortal(line, slots.line)}
      {children && slots.actions && createPortal(children, slots.actions)}
    </>
  );
}

/** Details open above the list on a phone: scroll to them when a row is tapped. On a laptop they sit beside it. */
export function useBringIntoView<T extends HTMLElement>(openId: string | null) {
  const ref = useRef<T>(null);
  const active = useNewLook();
  useEffect(() => {
    if (active && openId && ref.current && window.innerWidth < 1024)
      ref.current.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [active, openId]);
  return ref;
}

export type Tone = "green" | "amber" | "gold" | "red" | "blue" | "grey";
const PILL: Record<Tone, string> = {
  green: "bg-[#E6F4EA] text-[#14612F] dark:bg-emerald-400/15 dark:text-emerald-300",
  amber: "bg-[#FEF3E2] text-[#8A4F00] dark:bg-amber-400/15 dark:text-amber-300",
  gold: "bg-[#FBF3D8] text-[#6B5000] dark:bg-yellow-300/15 dark:text-yellow-200",
  red: "bg-[#FDECEC] text-[#9F1D14] dark:bg-red-400/15 dark:text-red-300",
  blue: "bg-[#E8F0FE] text-[#1D4ED8] dark:bg-blue-400/15 dark:text-blue-300",
  grey: "bg-[#EEF1EF] text-[#46544B] dark:bg-white/10 dark:text-foreground",
};
const VALUE: Record<Tone, string> = {
  green: "text-primary",
  amber: "text-[#8A4F00] dark:text-amber-300",
  gold: "text-[#6B5000] dark:text-yellow-200",
  red: "text-[#B42318] dark:text-red-300",
  blue: "text-[#1D4ED8] dark:text-blue-300",
  grey: "text-foreground",
};

/** Status: a coloured dot plus words, so it never relies on colour alone. */
export function Pill({
  tone = "grey",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-0.5 pl-2 pr-2.5 text-xs font-semibold",
        PILL[tone],
        className,
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

export type Stat = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  active?: boolean;
  onClick?: () => void;
};

/** The tab's key numbers in one strip. A number that filters the list is a button. */
export function StatStrip({ items, label }: { items: Stat[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border @3xl:flex"
    >
      {items.map((s, i) => {
        const body = (
          <>
            <span className="block text-xs text-muted-foreground">{s.label}</span>
            <span
              className={cn(
                "mt-0.5 block whitespace-nowrap font-display text-xl font-bold leading-tight",
                VALUE[s.tone ?? "grey"],
              )}
            >
              {s.value}
            </span>
            {s.hint && <span className="mt-0.5 block text-xs text-muted-foreground">{s.hint}</span>}
          </>
        );
        const cls = cn(
          "block h-full w-full px-4 py-3 text-left",
          s.active ? "bg-[#EAF5EE] dark:bg-primary/25" : "bg-card",
        );
        return (
          <li
            key={s.label}
            className={cn(
              "min-w-0 flex-1",
              i === items.length - 1 && items.length % 2 === 1 && "col-span-2",
            )}
          >
            {s.onClick ? (
              <button
                type="button"
                aria-pressed={!!s.active}
                onClick={s.onClick}
                className={cn(cls, !s.active && "hover:bg-muted")}
              >
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Filter buttons in one bar; scrolls sideways on a phone. */
export function Segments<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="max-w-full overflow-x-auto">
      <div className="inline-flex gap-1 rounded-xl border border-border bg-card p-1">
        {items.map((s) => {
          const on = s.id === value;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(s.id)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[0.82rem] font-semibold sm:h-9",
                on ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
              )}
            >
              {s.label}
              {!!s.count && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[0.7rem] leading-[1.15rem]",
                    on ? "bg-white text-[#0B3D20]" : "bg-muted text-foreground",
                  )}
                >
                  {s.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const initials = (name: string | null | undefined) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join("")
    .toUpperCase() || "?";

export function Initials({ name, className }: { name: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#E6F4EA] text-xs font-bold text-[#0B3D20] dark:bg-emerald-400/15 dark:text-emerald-200",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export const CARD = "rounded-2xl border border-border bg-card";

/** "Today 10:12", "Yesterday 17:40", "22 Dec, 14:10": South African time. */
export function shortWhen(iso: string, now = new Date()): string {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Johannesburg",
  });
  if (day(d) === day(now)) return `Today ${time}`;
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return `Yesterday ${time}`;
  const sameYear = day(d).slice(0, 4) === day(now).slice(0, 4);
  return `${d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "Africa/Johannesburg" })}, ${time}`;
}
