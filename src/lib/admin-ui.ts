/**
 * The admin's two looks (18 Dec 2026): the new grouped layout and the classic one, side by side. Pure, unit-tested.
 *  - ?ui=classic or ?ui=new in the address wins (and is remembered), so a link can open either.
 *  - Otherwise the staff member's last choice on this browser, else the new look.
 * Sections keep their addresses (/admin#pos) in both looks.
 */
export type AdminUi = "new" | "classic";
export const ADMIN_UI_KEY = "cannaplug.admin.ui";

export function resolveAdminUi(search: string, stored: string | null): AdminUi {
  const asked = new URLSearchParams(search).get("ui");
  if (asked === "classic" || asked === "new") return asked;
  return stored === "classic" ? "classic" : "new";
}

export type NavGroupId =
  "home" | "sell" | "orders" | "catalogue" | "customers" | "marketing" | "insights" | "business";

/** The 23 tabs, in 8 groups. Every tab appears exactly once (tested). */
export const NAV_GROUPS: { id: NavGroupId; label: string; tabs: string[] }[] = [
  { id: "home", label: "Home", tabs: ["overview"] },
  { id: "sell", label: "Sell", tabs: ["pos", "loyalty", "demo-till"] },
  { id: "orders", label: "Orders", tabs: ["orders", "deliveries", "payments"] },
  { id: "catalogue", label: "Catalogue", tabs: ["products", "inventory"] },
  { id: "customers", label: "Customers", tabs: ["customers", "id-checks", "waivers", "clinical"] },
  { id: "marketing", label: "Marketing", tabs: ["promotions", "events", "newsroom"] },
  { id: "insights", label: "Insights", tabs: ["reports", "audit"] },
  {
    id: "business",
    label: "Business",
    tabs: ["staff", "stores", "billing", "notifications", "settings"],
  },
];

/** Labels in the new look (the classic look keeps its own). */
export const NEW_LABELS: Record<string, string> = {
  overview: "Home",
  pos: "Point of sale",
  loyalty: "Loyalty & Plug Back",
  "demo-till": "Demo till",
  orders: "Online orders",
  deliveries: "Collections & deliveries",
  payments: "Payments",
  products: "Products",
  inventory: "Inventory",
  customers: "Customers",
  "id-checks": "ID checks",
  waivers: "Waivers",
  clinical: "Clinical docs",
  promotions: "Email & promotions",
  events: "Events",
  newsroom: "Newsroom",
  reports: "Reports",
  audit: "Audit log",
  staff: "Staff",
  stores: "Stores",
  billing: "Billing",
  notifications: "Notifications",
  settings: "Settings",
};

export const groupOf = (tab: string): NavGroupId =>
  NAV_GROUPS.find((g) => g.tabs.includes(tab))?.id ?? "home";

/** Groups with the tabs this person may see; a group with nothing visible is left out. Badges are summed. */
export function visibleGroups(
  canSee: (tab: string) => boolean,
  badges: Record<string, number | undefined>,
) {
  return NAV_GROUPS.map((g) => {
    const tabs = g.tabs
      .filter(canSee)
      .map((id) => ({ id, label: NEW_LABELS[id] ?? id, badge: badges[id] ?? 0 }));
    return { ...g, tabs, badge: tabs.reduce((s, t) => s + (t.badge > 0 ? t.badge : 0), 0) };
  }).filter((g) => g.tabs.length > 0);
}

export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
