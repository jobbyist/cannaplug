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
