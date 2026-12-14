import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** The store ids this staff member may see, optionally narrowed to one store they asked for. Throws "forbidden" when they
 * name a store they do not work at. Admins see every store. The browser only ever sends a store id; the rule lives in the
 * database (staff_store_ids / _resolve_stores). */
export async function resolveStoreScope(
  userId: string,
  storeId?: string | null,
): Promise<string[]> {
  const { data, error } = await supabaseAdmin.rpc("_resolve_stores", {
    p_actor: userId,
    p_store: storeId ?? null,
  });
  if (error) throw error;
  return (data ?? []) as unknown as string[];
}

export type StaffStore = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  hours: string | null;
  is_active: boolean;
  is_default: boolean;
};

export async function listMyStores(userId: string): Promise<StaffStore[]> {
  const { data, error } = await supabaseAdmin.rpc("staff_my_stores", { p_actor: userId });
  if (error) throw error;
  return (data ?? []) as unknown as StaffStore[];
}

/** Throws unless the order belongs to a store the staff member works at. */
export async function assertOrderInScope(userId: string, orderId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("store_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("order_not_found");
  const scope = await resolveStoreScope(userId, null);
  if (!scope.includes((data as unknown as { store_id: string }).store_id)) {
    throw new Error("forbidden: no access to this store");
  }
}

/** The audit-log rows a staff member may see: events tagged with one of their stores, plus shop-wide and pre-store events when
 * the main store is in view (those belong to the main store). Returns a PostgREST `or` filter. */
export async function auditScopeFilter(userId: string, storeId?: string | null): Promise<string> {
  const scope = await resolveStoreScope(userId, storeId);
  const { data } = await supabaseAdmin.rpc("_default_store_id");
  if (scope.length === 0) throw new Error("forbidden");
  const parts = [`store_id.in.(${scope.join(",")})`];
  if (typeof data === "string" && scope.includes(data)) parts.push("store_id.is.null");
  return parts.join(",");
}

/** The one store a stock change applies to. A person who works at a single store always gets that store; a person who works
 * at several (an admin) must have chosen one, so stock never lands in the wrong store by default. The database checks the
 * access again. */
export async function resolveWriteStore(userId: string, storeId?: string | null): Promise<string> {
  const scope = await resolveStoreScope(userId, storeId ?? null);
  if (scope.length === 0) throw new Error("forbidden: no access to a store");
  if (!storeId && scope.length > 1) {
    throw new Error("store_required: choose a store first, using the store switcher at the top");
  }
  return scope[0]!;
}

export type StoreAvailability = {
  product_id: string;
  on_hand: number;
  held: number;
  available: number;
  expired: number;
  batches: number;
};

/** Stock levels for the given stores, one row per product (summed across the stores when there is more than one). */
export async function availabilityForStores(storeIds: string[]): Promise<StoreAvailability[]> {
  const { data, error } = await supabaseAdmin.rpc("inventory_availability_for", {
    p_stores: storeIds,
  });
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((r) => ({
    product_id: r.product_id,
    on_hand: Number(r.on_hand ?? 0),
    held: Number(r.held ?? 0),
    available: Number(r.available ?? 0),
    expired: Number(r.expired ?? 0),
    batches: Number(r.batches ?? 0),
  }));
}

/** Stock for the public storefront: a product counts as in stock when any open store has it. The exact store is chosen at
 * checkout, where the quote and the stock hold use that store's stock only. */
export async function availabilityAcrossOpenStores(): Promise<StoreAvailability[]> {
  const { data, error } = await supabaseAdmin.from("stores").select("id").eq("is_active", true);
  if (error) throw error;
  const ids = (data ?? []).map((r) => r.id);
  return ids.length ? availabilityForStores(ids) : [];
}
