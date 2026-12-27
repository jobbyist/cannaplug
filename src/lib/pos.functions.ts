import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { friendlyStaffErrors } from "@/lib/staff-errors.middleware";
import {
  adjustStock,
  findPosSale,
  getDemoTillCatalog,
  getPosCustomerRewards,
  searchPosCustomers,
  getPosOverview,
  listBatches,
  posAddExpense,
  posCloseSession,
  posCompleteSale,
  posOpenSession,
  posRefundSale,
  posReviewSession,
  posVoidExpense,
  posVoidSale,
  receiveStock,
  upsertDrawer,
} from "@/lib/pos-data.server";
import { assertRole } from "@/lib/admin-data.server";
import { isTenths } from "@/lib/qty";

/**
 * Server-function boundary for the POS. Inputs are validated here; the acting user comes ONLY from
 * the authenticated context. The browser never supplies prices, totals, stock levels or an actor.
 */

const idempotencyKey = z.string().min(8).max(128);
const uuid = z.string().uuid();
const money = z
  .string()
  .regex(/^[0-9]{1,8}(\.[0-9]{1,2})?$/, "Amount must be a positive number with at most 2 decimals");
const method = z.enum(["cash", "card", "eft", "paypal"]);
const reference = z.string().trim().min(4).max(100).optional();

export const getPosOverviewFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d: { storeId?: string | null } | undefined) =>
    z
      .object({ storeId: z.string().uuid().nullish() })
      .default({})
      .parse(d ?? {}),
  )
  .handler(({ context, data }) => getPosOverview(context.userId, data.storeId ?? null));

export const getDemoTillCatalogFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(({ context }) => getDemoTillCatalog(context.userId));

export const searchPosCustomersFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ search: z.string().trim().min(2).max(100) }).parse(d))
  .handler(({ context, data }) => searchPosCustomers(context.userId, data.search));

export const getPosCustomerRewardsFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ customerId: uuid }).parse(d))
  .handler(({ context, data }) => getPosCustomerRewards(context.userId, data.customerId));

export const openPosSessionFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ drawerId: uuid, openingFloat: money, key: idempotencyKey }).parse(d))
  .handler(({ context, data }) =>
    posOpenSession(context.userId, data.drawerId, data.openingFloat, data.key),
  );

export const closePosSessionFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        sessionId: uuid,
        actualCash: money,
        cashDeposited: money,
        note: z.string().max(500).optional(),
        key: idempotencyKey,
      })
      .refine((v) => Number(v.cashDeposited) <= Number(v.actualCash), {
        message: "The deposit cannot be more than the cash counted",
      })
      .parse(d),
  )
  .handler(({ context, data }) =>
    posCloseSession(
      context.userId,
      data.sessionId,
      data.actualCash,
      data.cashDeposited,
      data.note,
      data.key,
    ),
  );

/** Cash paid out of the till for a store expense. Descriptions must never hold customer, ID or health details. */
export const addPosExpenseFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        sessionId: uuid,
        amount: money,
        category: z.enum([
          "supplies",
          "cleaning",
          "transport",
          "food",
          "maintenance",
          "stock",
          "other",
        ]),
        description: z.string().trim().min(3).max(200),
        key: idempotencyKey,
      })
      .parse(d),
  )
  .handler(({ context, data }) =>
    posAddExpense(
      context.userId,
      data.sessionId,
      data.amount,
      data.category,
      data.description,
      data.key,
    ),
  );

export const voidPosExpenseFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ expenseId: uuid, reason: z.string().trim().min(3).max(200), key: idempotencyKey })
      .parse(d),
  )
  .handler(({ context, data }) =>
    posVoidExpense(context.userId, data.expenseId, data.reason, data.key),
  );

export const reviewPosSessionFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ sessionId: uuid, approve: z.boolean(), note: z.string().trim().min(3).max(500) })
      .parse(d),
  )
  .handler(({ context, data }) =>
    posReviewSession(context.userId, data.sessionId, data.approve, data.note),
  );

const discount = z
  .object({
    kind: z.enum(["percent", "amount"]),
    value: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/),
  })
  .strict();

export const completePosSaleFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        sessionId: uuid,
        // Only ids and quantities (plus a custom item's typed name and price): no total or stock value is accepted.
        items: z
          .array(
            z.union([
              z
                .object({
                  product_id: uuid,
                  // Weighed products can be sold in decimals (0.5 g steps); the database checks each product's step.
                  quantity: z
                    .number()
                    .min(0.1)
                    .max(9999)
                    .refine(isTenths, "Use at most one decimal place"),
                  discount: discount.optional(),
                  // A loyalty reward code (one unit free, paid in points). The database checks everything.
                  reward: z
                    .string()
                    .regex(/^[a-z_]{3,40}$/)
                    .optional(),
                })
                .strict(),
              // A custom item for this sale only: the one line whose name and price the cashier types. Never a
              // product, never stock; the database validates it again and audits the sale.
              z
                .object({
                  custom: z
                    .object({
                      name: z
                        .string()
                        .trim()
                        .min(2)
                        .max(80)
                        .regex(/^[^\p{Cc}]+$/u),
                      price: z
                        .string()
                        .regex(/^\d{1,6}(\.\d{1,2})?$/)
                        .refine((v) => Number(v) > 0 && Number(v) <= 100_000, "R0.01 to R100 000"),
                    })
                    .strict(),
                  quantity: z.number().int().min(1).max(9999),
                  discount: discount.optional(),
                })
                .strict(),
            ]),
          )
          .min(1)
          .max(100),
        // A sale with a 100% discount totals R0 and takes no payment; the database checks the payments equal the total.
        tenders: z.array(z.object({ method, amount: money, reference })).max(8),
        customerId: uuid.nullable(),
        // A signed dab waiver; only needed when the basket has a dab hit.
        waiverId: uuid.nullable().default(null),
        // Only the kind and the typed value: the database works out the cents.
        orderDiscount: discount.nullable().default(null),
        discountReason: z.string().trim().min(3).max(200).nullable().default(null),
        key: idempotencyKey,
      })
      .strict()
      .parse(d),
  )
  .handler(({ context, data }) => posCompleteSale(context.userId, data));

export const voidPosSaleFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ saleId: uuid, reason: z.string().trim().min(3).max(500), key: idempotencyKey })
      .parse(d),
  )
  .handler(({ context, data }) => posVoidSale(context.userId, data.saleId, data.reason, data.key));

export const refundPosSaleFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        saleId: uuid,
        sessionId: uuid,
        items: z
          .array(
            z.object({
              sale_item_id: uuid,
              quantity: z
                .number()
                .min(0.1)
                .max(9999)
                .refine(isTenths, "Use at most one decimal place"),
            }),
          )
          .min(1)
          .max(100),
        payouts: z
          .array(z.object({ method, amount: money, reference }))
          .min(1)
          .max(4),
        reason: z.string().trim().min(3).max(500),
        restock: z.boolean(),
        key: idempotencyKey,
      })
      .parse(d),
  )
  .handler(({ context, data }) => posRefundSale(context.userId, data));

export const findPosSaleFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ receipt: z.string().trim().min(4).max(40), storeId: z.string().uuid().nullish() })
      .parse(d),
  )
  .handler(({ context, data }) => findPosSale(context.userId, data.receipt, data.storeId ?? null));

export const listBatchesFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ productId: uuid, storeId: uuid.nullable().optional() }).parse(d))
  .handler(({ context, data }) =>
    listBatches(context.userId, data.productId, data.storeId ?? null),
  );

export const receiveStockFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        productId: uuid,
        batchCode: z.string().trim().min(1).max(60),
        quantity: z.number().min(0.1).max(100000).refine(isTenths, "Use at most one decimal place"),
        expiresAt: z.string().datetime().nullable(),
        unitCost: money.nullable(),
        notes: z.string().max(500).nullable(),
        key: idempotencyKey,
        storeId: uuid.nullable().optional(),
      })
      .parse(d),
  )
  .handler(({ context, data }) => receiveStock(context.userId, data));

export const adjustStockFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        batchId: uuid,
        delta: z
          .number()
          .refine(isTenths, "Use at most one decimal place")
          .refine((n) => n !== 0 && Math.abs(n) <= 100000, "Invalid quantity"),
        reason: z.string().trim().min(3).max(300),
        key: idempotencyKey,
      })
      .parse(d),
  )
  .handler(({ context, data }) => adjustStock(context.userId, data));

export const upsertDrawerFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        drawerId: uuid.nullable(),
        name: z.string().trim().min(1).max(80),
        location: z.string().trim().max(120).nullable(),
        isActive: z.boolean(),
        storeId: uuid.nullish(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    // Anyone who sells can add a till at their own store; changing one stays with managers (the database checks too).
    await assertRole(context.userId, data.drawerId ? "manager" : "budtender");
    return upsertDrawer(context.userId, { ...data, storeId: data.storeId ?? null });
  });
