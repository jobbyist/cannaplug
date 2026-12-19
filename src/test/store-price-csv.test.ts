import { describe, expect, it } from "vitest";
import { planStorePriceCsv, storePricesToCsv, type PricedProduct } from "@/lib/store-price-csv";

const products: PricedProduct[] = [
  { id: "p1", sku: "AG(001", name: "Astro Grape", price_rand: "24.00", regular_price_rand: null },
  { id: "p2", sku: "ZZ-1", name: "Zaza", price_rand: "100.00", regular_price_rand: null },
  { id: "p3", sku: "SALE-1", name: "On sale", price_rand: "80.00", regular_price_rand: "100.00" },
  { id: "p4", sku: "SAME", name: "Same", price_rand: "50.00", regular_price_rand: null },
];

describe("store price CSV plan", () => {
  it("sets a store price when it differs from the shop price, and reads only sku and price", () => {
    const csv = "sku,name,price\nAG(001,Totally renamed,50\nZZ-1,Zaza,120\n";
    const p = planStorePriceCsv(csv, products, new Map());
    expect(p.issues).toEqual([]);
    expect(p.sets.map((s) => [s.productId, s.to, s.shop])).toEqual([
      ["p1", 50, 24],
      ["p2", 120, 100],
    ]);
    // A plan has no way to carry a shared-price or name change.
    expect(Object.keys(p.sets[0]!).sort()).toEqual([
      "from",
      "line",
      "name",
      "productId",
      "shop",
      "sku",
      "to",
    ]);
    expect(p.sets[0]!.name).toBe("Astro Grape");
  });

  it("clears the store price when the file price equals the shop price, and skips no-ops", () => {
    const csv = "sku,price\nZZ-1,100\nSAME,50\nAG(001,50\n";
    const p = planStorePriceCsv(
      csv,
      products,
      new Map([
        ["p2", 120],
        ["p1", 50],
      ]),
    );
    expect(p.clears.map((c) => c.productId)).toEqual(["p2"]);
    expect(p.unchanged).toBe(2); // SAME (no own price, equals shop) and AG (already 50)
    expect(p.sets).toEqual([]);
  });

  it("compares with the regular price while a product is on sale", () => {
    const p = planStorePriceCsv("sku,price\nSALE-1,100\n", products, new Map());
    expect(p.sets).toEqual([]);
    expect(p.unchanged).toBe(1);
  });

  it("flags unknown and repeated SKUs and skips rows without a price", () => {
    const csv = "sku,price\nNOPE,10\nZZ-1,120\nZZ-1,130\nAG(001,\n";
    const p = planStorePriceCsv(csv, products, new Map());
    expect(p.issues.map((i) => i.problem).join("|")).toMatch(/repeated.*No product has this SKU/);
    expect(p.skipped).toBe(1);
  });

  it("exports each product at the store's price, else the shop price", () => {
    const csv = storePricesToCsv(products, new Map([["p2", 120]]));
    expect(csv).toContain("ZZ-1,Zaza,120.00");
    expect(csv).toContain("AG(001,Astro Grape,24.00");
    expect(csv).toContain("sku,name,price");
  });
});
