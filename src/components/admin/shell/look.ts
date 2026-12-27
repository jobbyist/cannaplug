import { createContext, useContext, useEffect, useRef } from "react";

/** Which admin look is on, and small helpers the redesigned tabs share (the visible parts are in kit.tsx). */
export type LookSlots = { line: HTMLElement | null; actions: HTMLElement | null };
export const AdminLook = createContext<LookSlots | null>(null);
export const useNewLook = () => useContext(AdminLook) !== null;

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

export const initials = (name: string | null | undefined) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join("")
    .toUpperCase() || "?";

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
