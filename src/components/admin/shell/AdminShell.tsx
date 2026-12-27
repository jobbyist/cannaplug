import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Plus,
  Settings2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AdminLook } from "@/components/admin/shell/look";
import { cn } from "@/lib/utils";
import { NEW_LABELS, groupOf, type NavGroupId, type visibleGroups } from "@/lib/admin-ui";

type Group = ReturnType<typeof visibleGroups>[number];

const ICONS: Record<NavGroupId, LucideIcon> = {
  home: Home,
  sell: CreditCard,
  orders: ClipboardList,
  catalogue: Package,
  customers: Users,
  marketing: Megaphone,
  insights: BarChart3,
  business: Settings2,
};

function Badge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-none text-destructive-foreground",
        className,
      )}
    >
      {n > 99 ? "99+" : n}
      <span className="sr-only"> need attention</span>
    </span>
  );
}

/** The grouped menu, used in the desktop sidebar and in the phone's "More" sheet. */
function GroupedNav({
  groups,
  active,
  onSelect,
  hrefFor,
}: {
  groups: Group[];
  active: string;
  onSelect: (tab: string) => void;
  hrefFor: (tab: string) => string;
}) {
  const activeGroup = groupOf(active);
  const [open, setOpen] = useState<NavGroupId | null>(activeGroup);
  useEffect(() => setOpen(activeGroup), [activeGroup]);
  // On a short laptop screen the open section can be below the fold of the menu: bring it into view.
  const list = useRef<HTMLUListElement>(null);
  const tabCount = groups.reduce((n, g) => n + g.tabs.length, 0);
  useEffect(() => {
    const show = () =>
      list.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.closest("li")
        ?.scrollIntoView?.({ block: "nearest" });
    show();
    // Again once the rest of the sidebar has settled (the install button and store switcher load after it).
    const later = setTimeout(show, 400);
    return () => clearTimeout(later);
  }, [active, open, tabCount]);
  const go = (e: React.MouseEvent, tab: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab / window keeps working
    e.preventDefault();
    onSelect(tab);
  };
  return (
    <ul ref={list} className="flex flex-col gap-0.5">
      {groups.map((g) => {
        const Icon = ICONS[g.id];
        const single = g.tabs.length === 1;
        const isOpen = open === g.id;
        const isActive = activeGroup === g.id;
        const head = cn(
          "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[0.9rem] transition lg:short:min-h-9",
          isActive ? "bg-primary/10 font-semibold text-primary" : "text-foreground hover:bg-muted",
        );
        return (
          <li key={g.id}>
            {single ? (
              <a
                href={hrefFor(g.tabs[0]!.id)}
                onClick={(e) => go(e, g.tabs[0]!.id)}
                className={head}
                aria-current={active === g.tabs[0]!.id ? "page" : undefined}
              >
                <Icon size={18} aria-hidden />
                <span className="flex-1">{g.label}</span>
                <Badge n={g.badge} />
              </a>
            ) : (
              <button
                type="button"
                className={head}
                aria-expanded={isOpen}
                onClick={() => {
                  setOpen(isOpen ? null : g.id);
                  if (!isActive) onSelect(g.tabs[0]!.id);
                }}
              >
                <Icon size={18} aria-hidden />
                <span className="flex-1 text-left">{g.label}</span>
                {!isOpen && <Badge n={g.badge} />}
                {isOpen ? (
                  <ChevronDown size={16} aria-hidden />
                ) : (
                  <ChevronRight size={16} aria-hidden />
                )}
              </button>
            )}
            {!single && isOpen && (
              <ul className="mb-1 mt-0.5 flex flex-col gap-0.5">
                {g.tabs.map((t) => (
                  <li key={t.id}>
                    <a
                      href={hrefFor(t.id)}
                      onClick={(e) => go(e, t.id)}
                      aria-current={active === t.id ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 items-center rounded-xl py-2 pl-11 pr-3 text-sm transition lg:short:min-h-8 lg:short:py-1",
                        active === t.id
                          ? "bg-muted font-semibold text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="flex-1">{t.label}</span>
                      <Badge n={t.badge} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export type AdminShellProps = {
  groups: Group[];
  active: string;
  onSelect: (tab: string) => void;
  hrefFor: (tab: string) => string;
  logo: string;
  search: ReactNode;
  storeSwitcher: ReactNode;
  bell: ReactNode;
  install: ReactNode;
  user: { name: string; roleLabel: string; onSignOut: () => void };
  onClassic: () => void;
  canSell: boolean;
  children: ReactNode;
};

/**
 * The new admin layout (approved 18 Dec 2026). Desktop: grouped side menu + top bar with search and "New sale".
 * Phone / small tablet: compact top bar, floating bottom bar (Home, Orders, +, Products, More) and a "More" sheet
 * with the full menu. Every section is the same panel the classic look shows.
 */
export function AdminShell(p: AdminShellProps) {
  const [more, setMore] = useState(false);
  const [bannerHidden, setBannerHidden] = useState(true);
  useEffect(() => {
    try {
      setBannerHidden(window.localStorage.getItem("cannaplug.admin.newLookSeen") === "1");
    } catch {
      setBannerHidden(false);
    }
  }, []);
  const hideBanner = () => {
    setBannerHidden(true);
    try {
      window.localStorage.setItem("cannaplug.admin.newLookSeen", "1");
    } catch {
      /* private mode */
    }
  };
  const choose = (tab: string) => {
    setMore(false);
    p.onSelect(tab);
  };
  const can = (tab: string) => p.groups.some((g) => g.tabs.some((t) => t.id === tab));
  const badgeOf = (tab: string) =>
    p.groups.flatMap((g) => g.tabs).find((t) => t.id === tab)?.badge ?? 0;
  const title = NEW_LABELS[p.active] ?? "";
  // Where the open tab puts its one-line summary and its main actions (see kit.tsx).
  const [line, setLine] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ line, actions }), [line, actions]);

  const footer = (
    <div className="flex flex-col gap-2 lg:short:gap-1">
      {p.install}
      <button
        type="button"
        onClick={p.onClassic}
        className="flex min-h-11 items-center gap-2.5 rounded-xl border border-dashed border-border px-3 text-left text-sm font-semibold text-primary hover:bg-muted lg:short:min-h-9 lg:max-xl:gap-2 lg:max-xl:text-[0.8rem]"
      >
        <ArrowLeftRight size={16} aria-hidden /> Switch to classic view
      </button>
      <div className="flex items-center gap-3 px-1 py-1">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#D4AF37] text-xs font-bold text-[#0B3D20]">
          {(p.user.name || "S").slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{p.user.name}</span>
          <span className="block text-xs text-muted-foreground">{p.user.roleLabel}</span>
        </span>
        <button
          type="button"
          onClick={p.user.onSignOut}
          aria-label="Sign out"
          className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <LogOut size={18} />
        </button>
      </div>
    </div>
  );

  const bottomItem = (tab: string, label: string, Icon: LucideIcon) =>
    can(tab) ? (
      <a
        href={p.hrefFor(tab)}
        onClick={(e) => {
          e.preventDefault();
          choose(tab);
        }}
        aria-current={p.active === tab ? "page" : undefined}
        className={cn(
          "relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px]",
          groupOf(p.active) === groupOf(tab)
            ? "font-semibold text-primary"
            : "text-muted-foreground",
        )}
      >
        <Icon size={22} aria-hidden />
        {label}
        {badgeOf(tab) > 0 && (
          <Badge n={badgeOf(tab)} className="absolute -top-0.5 right-1.5 h-4 min-w-4 text-[10px]" />
        )}
      </a>
    ) : null;

  return (
    <div className="admin-v2 flex min-h-dvh bg-[#F4F6F4] text-foreground dark:bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-card lg:flex xl:w-60 2xl:w-64">
        <div className="flex items-center gap-2 px-5 pb-3 pt-5 short:pb-2 short:pt-3">
          <Link to="/" aria-label="CannaPlug home">
            <img
              src={p.logo}
              alt="CannaPlug"
              className="h-6 w-auto dark:brightness-0 dark:invert"
            />
          </Link>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            Admin
          </span>
        </div>
        <div className="px-3 pb-2">{p.storeSwitcher}</div>
        <nav aria-label="Admin" className="min-h-0 flex-1 overflow-y-auto px-3 py-2 short:py-1">
          <GroupedNav groups={p.groups} active={p.active} onSelect={choose} hrefFor={p.hrefFor} />
        </nav>
        <div className="border-t border-border p-3 short:px-3 short:py-2">{footer}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="z-30 flex flex-wrap items-center gap-2 border-b border-border bg-card/95 px-4 py-3 backdrop-blur lg:sticky lg:top-0 sm:gap-3 sm:px-6 lg:short:py-2 xl:px-8">
          <Link to="/" aria-label="CannaPlug home" className="lg:hidden">
            <img
              src={p.logo}
              alt="CannaPlug"
              className="h-5 w-auto dark:brightness-0 dark:invert"
            />
          </Link>
          <div className="order-last w-full sm:order-none sm:w-auto sm:max-w-xl sm:flex-1">
            {p.search}
          </div>
          <span className="flex-1 sm:hidden" />
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-foreground hover:bg-muted" />
            {p.bell}
            {p.canSell && (
              <a
                href={p.hrefFor("pos")}
                onClick={(e) => {
                  e.preventDefault();
                  choose("pos");
                }}
                className="hidden h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:inline-flex"
              >
                <Plus size={18} aria-hidden /> New sale
              </a>
            )}
          </div>
        </header>

        {!bannerHidden && (
          <div className="mx-4 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary sm:mx-6 xl:mx-8">
            <span className="min-w-[14rem] flex-1">
              You&apos;re using the new admin. Everything works the same; only the layout has
              changed.
            </span>
            <button
              type="button"
              className="min-h-11 font-semibold underline-offset-2 hover:underline"
              onClick={p.onClassic}
            >
              Switch to classic view
            </button>
            <button
              type="button"
              aria-label="Dismiss"
              className="grid h-11 w-11 place-items-center"
              onClick={hideBanner}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 pb-32 pt-5 sm:px-6 lg:pb-10 lg:short:pt-4 xl:px-8">
          {p.active !== "overview" && title && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:short:mb-3">
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold text-primary">{title}</h1>
                <div ref={setLine} className="text-sm text-muted-foreground empty:hidden" />
              </div>
              <div ref={setActions} className="flex flex-wrap gap-2 empty:hidden" />
            </div>
          )}
          <div
            className={cn(
              "admin-fit @container",
              p.active !== "overview" && title && "admin-panel",
            )}
          >
            <AdminLook.Provider value={slots}>{p.children}</AdminLook.Provider>
          </div>
        </main>
      </div>

      {/* Phone / tablet bottom bar */}
      <nav
        aria-label="Admin quick menu"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex h-16 max-w-lg items-center justify-around rounded-[1.35rem] bg-card px-1 shadow-[0_8px_24px_rgba(11,61,32,0.16)] dark:border dark:border-border dark:shadow-[0_8px_24px_rgba(0,0,0,0.5)] lg:hidden"
      >
        {bottomItem("overview", "Home", Home)}
        {bottomItem("orders", "Orders", ClipboardList)}
        {p.canSell && (
          <a
            href={p.hrefFor("pos")}
            onClick={(e) => {
              e.preventDefault();
              choose("pos");
            }}
            aria-label="New sale"
            className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_rgba(11,61,32,0.35)]"
          >
            <Plus size={26} aria-hidden />
          </a>
        )}
        {bottomItem("products", "Products", Boxes)}
        <button
          type="button"
          onClick={() => setMore(true)}
          aria-expanded={more}
          className="flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground"
        >
          <Menu size={22} aria-hidden />
          More
        </button>
      </nav>

      {more && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin menu"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40 lg:hidden"
          onClick={() => setMore(false)}
        >
          <div
            className="max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-primary">Menu</span>
              <button
                type="button"
                aria-label="Close menu"
                className="grid h-11 w-11 place-items-center"
                onClick={() => setMore(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="mb-3">{p.storeSwitcher}</div>
            <GroupedNav groups={p.groups} active={p.active} onSelect={choose} hrefFor={p.hrefFor} />
            <div className="mt-3 border-t border-border pt-3">{footer}</div>
          </div>
        </div>
      )}
    </div>
  );
}
