import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { friendlyStaffErrors } from "@/lib/staff-errors.middleware";

const csv = z
  .string()
  .min(5)
  .max(2 * 1024 * 1024);

/** Manager+: current products as a CSV in the template's columns. */
export const exportProductsCsvFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { exportProductsCsv } = await import("@/lib/product-csv.server");
    return exportProductsCsv(context.userId);
  });

/** Manager+: dry run of an uploaded product CSV. Writes nothing. */
export const previewProductCsvFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((data) => z.object({ csv }).parse(data))
  .handler(async ({ context, data }) => {
    const { previewProductCsv } = await import("@/lib/product-csv.server");
    return previewProductCsv(context.userId, data.csv);
  });

/** Manager+: applies the uploaded product CSV in one transaction. */
export const commitProductCsvFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((data) => z.object({ csv, key: z.string().min(8).max(100) }).parse(data))
  .handler(async ({ context, data }) => {
    const { commitProductCsv } = await import("@/lib/product-csv.server");
    return commitProductCsv(context.userId, data.csv, data.key);
  });

const storeId = z.string().uuid();

/** Manager+: one store's prices as a CSV (sku, name, price). */
export const exportStorePricesCsvFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((data) => z.object({ storeId }).parse(data))
  .handler(async ({ context, data }) => {
    const { exportStorePricesCsv } = await import("@/lib/product-csv.server");
    return exportStorePricesCsv(context.userId, data.storeId);
  });

/** Manager+: dry run of a store price CSV. Writes nothing. */
export const previewStorePriceCsvFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((data) => z.object({ storeId, csv }).parse(data))
  .handler(async ({ context, data }) => {
    const { previewStorePriceCsv } = await import("@/lib/product-csv.server");
    return previewStorePriceCsv(context.userId, data.storeId, data.csv);
  });

/** Manager+: saves a store price CSV as that store's own till prices. Shared product prices are never touched. */
export const commitStorePriceCsvFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((data) => z.object({ storeId, csv, key: z.string().min(8).max(100) }).parse(data))
  .handler(async ({ context, data }) => {
    const { commitStorePriceCsv } = await import("@/lib/product-csv.server");
    return commitStorePriceCsv(context.userId, data.storeId, data.csv, data.key);
  });
