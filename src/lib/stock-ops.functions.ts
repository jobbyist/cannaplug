import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { friendlyStaffErrors } from "@/lib/staff-errors.middleware";
import {
  cancelStockTake,
  getStockTake,
  postStockTake,
  quickAdjustStock,
  receiveDelivery,
  recordStockCount,
  recordStockCounts,
  startStockTake,
} from "@/lib/stock-ops.server";
import { isTenths } from "@/lib/qty";

/**
 * /admin → Inventory: stock takes, quick add / remove and deliveries. The acting user comes only from the session;
 * the browser sends ids, quantities and a one-time key, never a role or a price.
 */

const uuid = z.string().uuid();
const key = z.string().min(8).max(120);
/** A stock quantity: weighed products take one decimal place (27.4 g), everything else is whole (the database checks). */
const tenths = (min: number, max: number) =>
  z.number().min(min).max(max).refine(isTenths, "Use at most one decimal place");
const qty = z.number().refine(isTenths, "Use at most one decimal place");

export const getStockTakeFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ storeId: uuid.nullable().optional() }).optional().parse(d))
  .handler(({ context, data }) => getStockTake(context.userId, data?.storeId ?? null));

export const startStockTakeFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        note: z.string().trim().max(300).nullable(),
        category: z.string().trim().min(1).max(80).nullable(),
        key,
        storeId: uuid.nullable().optional(),
      })
      .parse(d),
  )
  .handler(({ context, data }) => startStockTake(context.userId, data));

export const recordStockCountFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z.object({ stockTakeId: uuid, productId: uuid, counted: tenths(0, 1_000_000), key }).parse(d),
  )
  .handler(({ context, data }) => recordStockCount(context.userId, data));

export const recordStockCountsFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        stockTakeId: uuid,
        lines: z
          .array(z.object({ productId: uuid, counted: tenths(0, 1_000_000) }))
          .min(1)
          .max(3000)
          .refine(
            (ls) => new Set(ls.map((l) => l.productId)).size === ls.length,
            "Each product once",
          ),
        key,
      })
      .parse(d),
  )
  .handler(({ context, data }) => recordStockCounts(context.userId, data));

export const postStockTakeFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ stockTakeId: uuid, key }).parse(d))
  .handler(({ context, data }) => postStockTake(context.userId, data));

export const cancelStockTakeFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ stockTakeId: uuid, key }).parse(d))
  .handler(({ context, data }) => cancelStockTake(context.userId, data));

export const quickAdjustStockFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        productId: uuid,
        delta: qty.refine((n) => n !== 0 && Math.abs(n) <= 100_000, "Invalid quantity"),
        reason: z.string().trim().min(3).max(300),
        key,
        storeId: uuid.nullable().optional(),
      })
      .parse(d),
  )
  .handler(({ context, data }) => quickAdjustStock(context.userId, data));

export const receiveDeliveryFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        supplier: z.string().trim().max(120).nullable(),
        reference: z.string().trim().max(40).nullable(),
        lines: z
          .array(
            z.object({
              productId: uuid,
              quantity: tenths(0.1, 100_000),
              unitCost: z
                .string()
                .regex(/^\d{1,7}(\.\d{1,2})?$/)
                .nullable(),
              expiresOn: z
                .string()
                .regex(/^\d{4}-\d{2}-\d{2}$/)
                .nullable(),
            }),
          )
          .min(1)
          .max(200),
        key,
        storeId: uuid.nullable().optional(),
      })
      .parse(d),
  )
  .handler(({ context, data }) => receiveDelivery(context.userId, data));
