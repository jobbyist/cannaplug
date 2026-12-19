// Store price CSV: sets one store's till prices from a spreadsheet. Pure planning; nothing here touches the database.
// Only the sku and price columns are used. Every other column is ignored, so this can never change a shared product.
import { parseProductCsv, toCsv, type CsvIssue } from "@/lib/product-csv";

export type PricedProduct = {
  id: string;
  sku: string | null;
  name: string;
  price_rand: number | string;
  regular_price_rand: number | string | null;
};

export type StorePriceChange = {
  line: number;
  sku: string;
  name: string;
  productId: string;
  from: number | null; // the store's current own price (null = shop price)
  to: number | null; // null = clear the store price, use the shop price
  shop: number;
};

export type StorePricePlan = {
  sets: StorePriceChange[];
  clears: StorePriceChange[];
  unchanged: number;
  skipped: number; // rows with no price cell
  issues: CsvIssue[];
  notes: string[];
};

const shopPrice = (p: PricedProduct) => Number(p.regular_price_rand ?? p.price_rand);

export function planStorePriceCsv(
  csv: string,
  products: PricedProduct[],
  current: Map<string, number>,
): StorePricePlan {
  const parsed = parseProductCsv(csv);
  const bySku = new Map(
    products.filter((p) => p.sku).map((p) => [String(p.sku).trim().toLowerCase(), p]),
  );
  const plan: StorePricePlan = {
    sets: [],
    clears: [],
    unchanged: 0,
    skipped: 0,
    issues: [...parsed.issues],
    notes: ["Only the sku and price columns are used. Nothing else in the file is changed."],
  };
  const seen = new Set<string>();
  for (const row of parsed.rows) {
    if (row.price === undefined) {
      plan.skipped += 1;
      continue;
    }
    const key = row.sku.trim().toLowerCase();
    if (seen.has(key)) {
      plan.issues.push({
        line: row.line,
        sku: row.sku,
        problem: "This SKU appears twice in the file.",
      });
      continue;
    }
    seen.add(key);
    const p = bySku.get(key);
    if (!p) {
      plan.issues.push({
        line: row.line,
        sku: row.sku,
        problem: "No product has this SKU. Add it in the shop first.",
      });
      continue;
    }
    const to = Number(row.price);
    if (!Number.isFinite(to) || to <= 0) {
      plan.issues.push({ line: row.line, sku: row.sku, problem: "Price must be more than R0." });
      continue;
    }
    const shop = shopPrice(p);
    const from = current.get(p.id) ?? null;
    const change = { line: row.line, sku: row.sku, name: p.name, productId: p.id, from, shop };
    if (to === shop) {
      // Same as the shop price: the store needs no price of its own.
      if (from === null) plan.unchanged += 1;
      else plan.clears.push({ ...change, to: null });
    } else if (from === to) plan.unchanged += 1;
    else plan.sets.push({ ...change, to });
  }
  return plan;
}

/** sku, name, price: each product at this store (its own price, else the shop price). Edit the price column and upload it back. */
export function storePricesToCsv(products: PricedProduct[], current: Map<string, number>): string {
  const rows = products
    .filter((p) => p.sku)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => [String(p.sku), p.name, (current.get(p.id) ?? shopPrice(p)).toFixed(2)]);
  return toCsv([["sku", "name", "price"], ...rows]);
}
