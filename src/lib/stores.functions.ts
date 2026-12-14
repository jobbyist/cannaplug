import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { friendlyStaffErrors } from "@/lib/staff-errors.middleware";

/** The stores the signed-in staff member works at (admins: all), for the store switcher. */
export const getMyStoresFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listMyStores } = await import("@/lib/stores.server");
    return listMyStores(context.userId);
  });

/** Active stores for the signup page and checkout. Public; only name, address and hours. */
export const listPublicStoresFn = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("stores")
    .select("id,code,name,address,hours")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []) as unknown as {
    id: string;
    code: string;
    name: string;
    address: string | null;
    hours: string | null;
  }[];
});

/** Admin: staff with the stores they work at, for the Stores screen. */
export const listStaffStoresFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("admin_staff_stores_list", {
      p_actor: context.userId,
    });
    if (error) throw error;
    return (data ?? []) as unknown as {
      user_id: string;
      email: string;
      full_name: string | null;
      role: string;
      store_ids: string[];
    }[];
  });

/** Admin: every store (including inactive) with its details. */
export const listAllStoresFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertRole } = await import("@/lib/admin-data.server");
    await assertRole(context.userId, "admin");
    const { data, error } = await supabaseAdmin
      .from("stores")
      .select("id,code,name,address,phone,hours,is_active,is_default")
      .order("sort_order");
    if (error) throw error;
    return (data ?? []) as unknown as {
      id: string;
      code: string;
      name: string;
      address: string | null;
      phone: string | null;
      hours: string | null;
      is_active: boolean;
      is_default: boolean;
    }[];
  });

export const saveStoreFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        id: z.string().uuid().nullable(),
        code: z.string().trim().min(2).max(30),
        name: z.string().trim().min(2).max(80),
        address: z.string().trim().max(200).nullish(),
        phone: z.string().trim().max(40).nullish(),
        hours: z.string().trim().max(200).nullish(),
        isActive: z.boolean(),
        key: z.string().min(8).max(100),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("admin_store_save", {
      p_actor: context.userId,
      p_id: data.id,
      p_code: data.code,
      p_name: data.name,
      p_address: data.address ?? null,
      p_phone: data.phone ?? null,
      p_hours: data.hours ?? null,
      p_is_active: data.isActive,
      p_key: data.key,
    });
    if (error) throw error;
    return { ok: true };
  });

export const setStaffStoresFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        targetUserId: z.string().uuid(),
        storeIds: z.array(z.string().uuid()).min(1).max(20),
        key: z.string().min(8).max(100),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("admin_staff_store_set", {
      p_actor: context.userId,
      p_user: data.targetUserId,
      p_store_ids: data.storeIds,
      p_key: data.key,
    });
    if (error) throw error;
    return { ok: true };
  });

export const setCustomerStoreFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        targetUserId: z.string().uuid(),
        storeId: z.string().uuid(),
        reason: z.string().trim().min(3).max(200),
        key: z.string().min(8).max(100),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("admin_set_customer_store", {
      p_actor: context.userId,
      p_user: data.targetUserId,
      p_store: data.storeId,
      p_reason: data.reason,
      p_key: data.key,
    });
    if (error) throw error;
    return { ok: true };
  });

/** Manager+: the product list with this store's own price (blank = the shop price applies). */
export const listStorePricesFn = createServerFn({ method: "GET" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) => z.object({ storeId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertRole } = await import("@/lib/admin-data.server");
    await assertRole(context.userId, "manager");
    const [prices, products] = await Promise.all([
      supabaseAdmin.rpc("admin_store_prices_list", {
        p_actor: context.userId,
        p_store: data.storeId,
      }),
      supabaseAdmin
        .from("products")
        .select("id,name,category,price_rand")
        .eq("is_active", true)
        .order("name")
        .range(0, 4999),
    ]);
    if (prices.error) throw prices.error;
    if (products.error) throw products.error;
    const own = new Map(
      ((prices.data ?? []) as unknown as { product_id: string; price: number | string }[]).map(
        (r) => [r.product_id, Number(r.price)],
      ),
    );
    return (products.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      shop_price: Number(p.price_rand),
      store_price: own.get(p.id) ?? null,
    }));
  });

/** Manager+: set (or clear, with null) one product's price at one store. Stores never see each other's prices change. */
export const setStorePriceFn = createServerFn({ method: "POST" })
  .middleware([friendlyStaffErrors, requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        productId: z.string().uuid(),
        storeId: z.string().uuid(),
        price: z.number().gt(0).max(100000).nullable(),
        key: z.string().min(8).max(100),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("admin_store_price_set", {
      p_actor: context.userId,
      p_product: data.productId,
      p_store: data.storeId,
      p_price: data.price,
      p_idempotency_key: data.key,
    });
    if (error) throw error;
    return { ok: true };
  });
