/**
 * Pure POS helpers (no React, no network) so they can be unit-tested.
 *
 * IMPORTANT: everything here is presentation-only. The server recomputes every price, total and
 * stock decision in PostgreSQL; a mismatch between these numbers and the server's is rejected
 * server-side (tender_mismatch / insufficient_stock), never trusted.
 */

import { rewardCoversProduct } from "@/lib/rewards-logic";
import { saleStep, snapUp, snapDown } from "@/lib/sale-step";
import { addQty, lineCents, roundQty, subQty, toTenths } from "@/lib/qty";

export type TenderMethod = "cash" | "card" | "eft" | "paypal";

export const TENDER_METHODS: { id: TenderMethod; label: string; needsReference: boolean }[] = [
  { id: "cash", label: "Cash", needsReference: false },
  { id: "card", label: "Card", needsReference: true },
  { id: "eft", label: "EFT", needsReference: true },
  { id: "paypal", label: "PayPal", needsReference: true },
];

export type CatalogItem = {
  id: string;
  slug: string;
  name: string;
  category: string;
  subcategory: string | null;
  strain_type: string | null;
  unit: string | null;
  price_rand: number;
  /** The normal price while a sale runs (shown struck through); price_rand is what the till charges. */
  regular_price_rand?: number | null;
  /** When the sale ends (ISO), if it has an end. */
  sale_ends_at?: string | null;
  /** Weighed products are counted in grams; Outdoor flower is sold in 5 g batches. */
  sold_by_weight?: boolean;
  /** A dab hit: the till needs a signed waiver before this can be sold. */
  requires_waiver?: boolean;
  weight_step_g?: number | string | null;
  available: number;
};

/** How far one tap moves this product on the till (5 for Outdoor flower, otherwise 1). */
export const stepOf = (
  p: Pick<CatalogItem, "category" | "subcategory" | "name" | "sold_by_weight" | "weight_step_g">,
): number => saleStep(p);

/** A discount the cashier typed: a percentage ("10") or a rand amount ("15.50"). The server works out the cents. */
export type DiscountInput = { kind: "percent" | "amount"; value: string };

/** The grade in brackets at the end of a product's name, e.g. "Orange Road Stick (Greenhouse)" -> "greenhouse". */
export const gradeOf = (name: string): string | null =>
  /\(([^)]*)\)\s*$/.exec(name)?.[1]?.trim().toLowerCase() ?? null;

export type RewardOffer = {
  code: string;
  name: string;
  points_cost: number;
  grade: string;
  categories: string[];
};

/** Display only (the database decides): does this reward cover this product? */
export const rewardCovers = (
  r: RewardOffer,
  p: Pick<CatalogItem, "name" | "category"> & { subcategory?: string | null },
): boolean => rewardCoversProduct(r, p);

export type CartLine = {
  product: CatalogItem;
  quantity: number;
  discount?: DiscountInput | undefined;
  /** A loyalty reward code: one unit of this line is free, paid for in the member's points. */
  reward?: string | undefined;
  /** A custom item typed at the till for this sale only: not a product, no stock, never saved to the product list. */
  custom?: true | undefined;
};

/** Most a custom item may cost (the database enforces the same limit). */
export const CUSTOM_ITEM_MAX_CENTS = 10_000_000;

/** What is wrong with a custom item the cashier typed, or null when it can be added. */
export function customItemProblem(name: string, price: string): string | null {
  const n = name.trim();
  if (n.length < 2) return "Give the item a name (at least 2 characters).";
  if (n.length > 80) return "Keep the name to 80 characters.";
  const cents = parseCents(price);
  if (cents === null || cents <= 0) return "Enter a price in rand, like 45 or 45.50.";
  if (cents > CUSTOM_ITEM_MAX_CENTS) return "A custom item can be at most R100 000.";
  return null;
}

/**
 * A custom item as a basket line. It gets a one-off id (never a product id), so it can't merge with anything and the
 * catalogue refresh leaves it alone. Only its name and price are sent; the database prices it from those.
 */
export function customLine(
  name: string,
  priceCents: number,
  quantity = 1,
  id: string = crypto.randomUUID(),
): CartLine {
  return {
    product: {
      id: `custom:${id}`,
      slug: "custom",
      name: name.trim().replace(/\s+/g, " "),
      category: "Custom",
      subcategory: null,
      strain_type: null,
      unit: null,
      price_rand: priceCents / 100,
      available: 9999,
    },
    quantity: Math.min(Math.max(1, Math.floor(quantity)), 9999),
    custom: true,
  };
}

/** The line as the server function expects it: a product id, or a custom item's name and price. */
export function saleItemOf(l: CartLine) {
  const discount = sendableDiscount(l.discount);
  if (l.custom)
    return {
      custom: { name: l.product.name, price: centsToAmount(priceCents(l.product.price_rand)) },
      quantity: l.quantity,
      ...(discount ? { discount } : {}),
    };
  return {
    product_id: l.product.id,
    quantity: l.quantity,
    ...(discount ? { discount } : {}),
    ...(l.reward ? { reward: l.reward } : {}),
  };
}

export type TenderRow = { rowId: string; method: TenderMethod; amount: string; reference: string };

/** Parses "12", "12.5", "12.50" (max 2 decimals, non-negative) to integer cents; null when invalid. */
export function parseCents(input: string): number | null {
  const s = input.trim().replace(/^R\s*/i, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "0", frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export const centsToAmount = (cents: number): string => (cents / 100).toFixed(2);

export const priceCents = (price: number): number => Math.round(price * 100);

export function cartTotalCents(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + lineCents(l.product.price_rand, l.quantity), 0);
}

/**
 * Cents a discount takes off `baseCents`, or null when it is empty or invalid (so the till shows nothing
 * rather than a wrong number). Same rounding as the database, which has the final say.
 */
export function discountCents(
  d: DiscountInput | null | undefined,
  baseCents: number,
): number | null {
  if (!d || !d.value.trim()) return 0;
  const v = d.value.trim().replace(/^R\s*/i, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(v)) return null;
  const cents =
    d.kind === "percent"
      ? Number(v) > 100
        ? null
        : Math.round((baseCents * Number(v)) / 100)
      : Math.round(Number(v) * 100);
  return cents === null || cents > baseCents ? null : cents;
}

/** The staff rate, for display only: the database applies the real one (staff_purchase_percent) to the sale. */
export const STAFF_PERCENT = 20;

export type CartSummary = {
  grossCents: number;
  lineDiscountCents: number;
  /** The order-level discount that applies: the larger of a typed one and the staff rate (never both added). */
  orderDiscountCents: number;
  /** What the staff rate alone would take off (0 unless the customer is staff). */
  staffDiscountCents: number;
  /** The value of free reward items (one unit per reward line); it needs no typed reason. */
  rewardDiscountCents: number;
  /** What the customer pays. */
  totalCents: number;
  /** False when any typed discount is not valid yet. */
  discountsValid: boolean;
  hasDiscount: boolean;
  /** A discount the cashier typed (needs a reason); the staff rate alone does not. */
  hasManualDiscount: boolean;
};

export function cartSummary(
  lines: CartLine[],
  orderDiscount?: DiscountInput | null,
  staff = false,
): CartSummary {
  let gross = 0;
  let lineDisc = 0;
  let rewardDisc = 0;
  let valid = true;
  for (const l of lines) {
    // a line is priced to the cent (half up), like the database: 24.55 x 1.5 g = R36.83
    const base = lineCents(l.product.price_rand, l.quantity);
    gross += base;
    if (l.reward) {
      // One unit is free; a reward line carries no other discount.
      rewardDisc += priceCents(l.product.price_rand);
      continue;
    }
    const d = discountCents(l.discount, base);
    if (d === null) valid = false;
    else lineDisc += d;
  }
  lineDisc += rewardDisc;
  const net = gross - lineDisc;
  const o = discountCents(orderDiscount, net);
  if (o === null) valid = false;
  const manual = o ?? 0;
  // Staff rate: taken off what is left after line discounts, and not added to a typed order discount.
  const staffDisc = staff ? Math.round((net * STAFF_PERCENT) / 100) : 0;
  const orderDisc = Math.max(manual, staffDisc);
  // A 100% discount (a line, or the whole order) is allowed: the sale then totals R0 and takes no payment.
  const total = net - orderDisc;
  return {
    grossCents: gross,
    lineDiscountCents: lineDisc,
    orderDiscountCents: orderDisc,
    staffDiscountCents: staffDisc,
    rewardDiscountCents: rewardDisc,
    totalCents: total,
    discountsValid: valid,
    hasDiscount: lineDisc + orderDisc > 0,
    hasManualDiscount: lineDisc - rewardDisc + manual > 0,
  };
}

/** The discount to send, or undefined when empty. */
export const sendableDiscount = (d: DiscountInput | null | undefined) =>
  d && d.value.trim() ? { kind: d.kind, value: d.value.trim().replace(/^R\s*/i, "") } : undefined;

/**
 * Cents to hand back for `qty` more units of a line, given what was paid for the line (after any discount).
 * Same cumulative rounding as the database, so the refund of a whole line adds up to its line_total exactly.
 */
export function refundLineCents(
  lineTotal: number,
  quantity: number,
  alreadyRefunded: number,
  qty: number,
): number {
  if (qty <= 0 || quantity <= 0) return 0;
  const total = Math.round(lineTotal * 100);
  // quantities are exact to one decimal: work in whole tenths so there is no floating-point drift
  const q = toTenths(quantity);
  const upTo = (tenths: number) => Math.round((total * tenths) / q);
  const done = toTenths(alreadyRefunded);
  return upTo(done + toTenths(qty)) - upTo(done);
}

/** Keeps a quantity a whole number of steps, at least one step, and no more than what is in stock (or 9999). */
export const clampQuantity = (quantity: number, available: number, step = 1): number => {
  if (!Number.isFinite(quantity)) return step;
  // whole-step products drop a stray decimal (as before); half-gram products keep their exact tenths
  const wanted = Math.max(step, step < 1 ? roundQty(quantity) : Math.floor(quantity));
  const most = Math.max(snapDown(Math.min(available, 9999), step), step);
  return Math.min(snapUp(wanted, step), most);
};

/** "3*blue gelato" -> { quantity: 3, term: "blue gelato" }; plain text -> quantity 1. */
export function parseQuickQuantity(query: string): { quantity: number; term: string } {
  const m = /^\s*(\d{1,4}(?:[.,]\d)?)\s*[*x×]\s*(.*)$/i.exec(query);
  if (!m) return { quantity: 1, term: query.trim() };
  return {
    quantity: Math.max(0.1, Number((m[1] ?? "1").replace(",", "."))),
    term: (m[2] ?? "").trim(),
  };
}

/** Speed-first search: every whitespace-separated token must match name/category/strain/slug. */
export function searchCatalog(
  catalog: CatalogItem[],
  query: string,
  limit = 8,
  category: string | null = null,
): CatalogItem[] {
  const { term } = parseQuickQuantity(query);
  const tokens = term.toLowerCase().split(/\s+/).filter(Boolean);
  const inCategory = category ? catalog.filter((p) => p.category === category) : catalog;
  const matches = tokens.length
    ? inCategory.filter((p) => {
        const hay =
          `${p.name} ${p.category} ${p.subcategory ?? ""} ${p.strain_type ?? ""} ${p.slug}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
    : inCategory;
  // In-stock first, then name-prefix matches, then the catalogue's own order.
  const first = tokens[0] ?? "";
  return [...matches]
    .sort((a, b) => {
      const stock = Number(b.available > 0) - Number(a.available > 0);
      if (stock) return stock;
      const prefix =
        Number(b.name.toLowerCase().startsWith(first)) -
        Number(a.name.toLowerCase().startsWith(first));
      return prefix;
    })
    .slice(0, limit);
}

/** Categories on the till, in catalogue order of first appearance, with how many products each has. */
export function categoryCounts(catalog: CatalogItem[]): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of catalog)
    if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  return [...counts]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => a.category.localeCompare(b.category));
}

export function addToCart(lines: CartLine[], product: CatalogItem, quantity = 1): CartLine[] {
  const existing = lines.find((l) => l.product.id === product.id);
  if (existing) {
    return lines.map((l) =>
      l.product.id === product.id
        ? {
            ...l,
            quantity: clampQuantity(
              addQty(l.quantity, snapUp(quantity, stepOf(product))),
              product.available,
              stepOf(product),
            ),
          }
        : l,
    );
  }
  return [
    ...lines,
    { product, quantity: clampQuantity(quantity, product.available, stepOf(product)) },
  ];
}

export function setLineQuantity(
  lines: CartLine[],
  productId: string,
  quantity: number,
): CartLine[] {
  return lines.map((l) =>
    l.product.id === productId
      ? { ...l, quantity: clampQuantity(quantity, l.product.available, stepOf(l.product)) }
      : l,
  );
}

/** One tap on + or -: a whole step (5 g for Outdoor flower). Going below one step is ignored (the line is removed with Remove). */
export function stepLine(lines: CartLine[], productId: string, direction: 1 | -1): CartLine[] {
  return lines.map((l) => {
    if (l.product.id !== productId) return l;
    const step = stepOf(l.product);
    const next = direction === 1 ? addQty(l.quantity, step) : subQty(l.quantity, step);
    return next < step ? l : { ...l, quantity: clampQuantity(next, l.product.available, step) };
  });
}

export const removeLine = (lines: CartLine[], productId: string): CartLine[] =>
  lines.filter((l) => l.product.id !== productId);

export type TenderStatus = {
  sumCents: number;
  remainingCents: number;
  overCents: number;
  allValid: boolean;
  /**
   * The first card or EFT reference typed on more than one payment in this sale, if any. Every payment needs its
   * own slip or bank reference: the database refuses a reused one (so one slip cannot be counted twice).
   */
  duplicateReference: string | null;
  /** True only when every row is valid and the tenders equal the total exactly (server re-checks). */
  ok: boolean;
};

export function tenderStatus(totalCents: number, tenders: TenderRow[]): TenderStatus {
  let sum = 0;
  // A free sale (total R0) takes no payment at all; any other sale needs at least one.
  let allValid = totalCents === 0 ? tenders.length === 0 : tenders.length > 0;
  let duplicateReference: string | null = null;
  const seen = new Set<string>();
  for (const t of tenders) {
    const cents = parseCents(t.amount);
    const needsRef = TENDER_METHODS.find((m) => m.id === t.method)?.needsReference ?? false;
    if (cents === null || cents <= 0 || (needsRef && t.reference.trim().length < 4))
      allValid = false;
    const ref = t.reference.trim();
    if (needsRef && ref) {
      const k = `${t.method}\u0000${ref}`; // the database's rule: the same method and the same reference
      if (seen.has(k) && !duplicateReference) duplicateReference = ref;
      seen.add(k);
    }
    sum += cents ?? 0;
  }
  return {
    sumCents: sum,
    remainingCents: Math.max(totalCents - sum, 0),
    overCents: Math.max(sum - totalCents, 0),
    allValid,
    duplicateReference,
    ok: allValid && duplicateReference === null && totalCents >= 0 && sum === totalCents,
  };
}

/** Change to hand back for a cash payment where the customer gave `receivedCents`. */
export const cashChangeCents = (receivedCents: number, cashTenderCents: number): number =>
  Math.max(receivedCents - cashTenderCents, 0);

/**
 * Idempotency keys. A retry of the SAME request must reuse its key (so the server replays instead of
 * double-charging); a CHANGED request must get a fresh key (the server rejects key reuse with a
 * different payload). Keys are tied to a signature of the request.
 */
export function createKeyStore(
  gen: () => string = () => crypto.randomUUID(),
  initial: { sig: string; key: string } | null = null,
) {
  let current = initial;
  return {
    /** The last signature and its key, so they can be remembered across a reload. */
    current: () => current,
    keyFor(signature: string): string {
      if (!current || current.sig !== signature) current = { sig: signature, key: gen() };
      return current.key;
    },
    reset(): void {
      current = null;
    },
  };
}

export const salesSignature = (payload: unknown): string => JSON.stringify(payload);

/** Distributes a refund across the sale's tender methods (largest remaining capacity first). */
export function defaultPayouts(
  amountCents: number,
  capacityByMethod: Partial<Record<TenderMethod, number>>,
): { method: TenderMethod; cents: number }[] {
  const order = (Object.entries(capacityByMethod) as [TenderMethod, number][])
    .filter(([, cap]) => cap > 0)
    .sort((a, b) => b[1] - a[1]);
  const out: { method: TenderMethod; cents: number }[] = [];
  let left = amountCents;
  for (const [method, cap] of order) {
    if (left <= 0) break;
    const take = Math.min(left, cap);
    out.push({ method, cents: take });
    left -= take;
  }
  return out;
}
