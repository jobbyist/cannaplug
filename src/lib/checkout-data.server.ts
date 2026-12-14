import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import { friendlyMemberError, MemberError } from "@/lib/member-logic";
import { endExpiredSales } from "@/lib/sale-expiry.server";
import { assertCheckoutOpen } from "@/lib/commerce-suspension.server";
import { DELIVERY_PAUSED_MESSAGE, deliveryEnabled } from "@/lib/delivery-flag";

/**
 * Checkout data layer. The browser supplies product ids + quantities, ONE of its own saved address
 * ids, a delivery option code, contact details and the total it displayed. Prices, fees, stock and
 * the final total are computed by the database; the acting member is the verified JWT subject.
 */
type UserClient = SupabaseClient<Database>;

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw friendlyMemberError(res.error);
  return res.data as T;
}

export type CheckoutItem = { productId: string; quantity: number };

const toRpcItems = (items: CheckoutItem[]): Json =>
  items.map((i) => ({ product_id: i.productId, quantity: i.quantity }));

export type CheckoutQuoteLine = {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number | null;
  line_total: number | null;
  available: number;
  status: "ok" | "insufficient_stock" | "unavailable";
};

export type CheckoutQuote = {
  lines: CheckoutQuoteLine[];
  orderable: boolean;
  subtotal: number;
  delivery_method: string;
  delivery_label: string;
  delivery_fee: number;
  total: number | null;
  /** The staff rate (staff accounts only): taken off the goods, worked out by the database. */
  staff_purchase?: boolean;
  staff_percent?: number;
  staff_discount?: number;
};

export type PlacedOrder = {
  order_id: string;
  order_number: string;
  status: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  hold_minutes: number;
  staff_purchase?: boolean;
  staff_discount?: number;
  replayed?: boolean;
};

export async function listDeliveryOptions() {
  const { data, error } = await supabaseAdmin
    .from("delivery_options")
    .select("code,label,description,fee_rand,is_pickup,pickup_address")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw friendlyMemberError(error);
  // Delivery paused: only the pickup option is offered.
  return (data ?? []).filter((o) => deliveryEnabled() || o.is_pickup);
}

/** Refuses a delivery option while delivery is paused (pickup is always allowed). */
async function assertMethodAllowed(code: string) {
  if (deliveryEnabled()) return;
  const { data, error } = await supabaseAdmin
    .from("delivery_options")
    .select("is_pickup")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw friendlyMemberError(error);
  if (!data?.is_pickup) throw new MemberError(DELIVERY_PAUSED_MESSAGE);
}

export async function quoteCheckout(
  userId: string,
  items: CheckoutItem[],
  deliveryMethod: string,
  storeId: string | null = null,
) {
  await assertMethodAllowed(deliveryMethod);
  await endExpiredSales(null);
  return unwrap(
    await supabaseAdmin.rpc("checkout_quote_for", {
      p_user_id: userId,
      p_items: toRpcItems(items),
      p_delivery_method: deliveryMethod,
      ...(storeId ? { p_store: storeId } : {}),
    }),
  ) as unknown as CheckoutQuote;
}

export async function listCheckoutAddresses(db: UserClient) {
  // RLS: only the signed-in member's own addresses are returned.
  return (
    unwrap(
      await db
        .from("addresses")
        .select(
          "id,label,recipient_name,phone,line1,line2,suburb,city,province,postal_code,delivery_notes,is_default",
        )
        .order("is_default", { ascending: false })
        .order("updated_at", { ascending: false }),
    ) ?? []
  );
}

export type PlaceOrderInput = {
  items: CheckoutItem[];
  contactName: string;
  contactPhone: string;
  deliveryMethod: string;
  /** Not needed for in-store pickup. */
  addressId: string | null;
  paymentMethod: "eft" | "card" | "paypal" | "cash";
  expectedTotal: number;
  notes: string | null;
  key: string;
  /** The store the order is collected from / stocked from; null = the member's own store. */
  storeId?: string | null | undefined;
};

export async function placeCheckoutOrder(userId: string, input: PlaceOrderInput) {
  await assertCheckoutOpen();
  // Only accept a method that is actually available: a configured provider, or EFT once the owner has
  // confirmed the bank details (never place an order the member cannot pay).
  const { availableOnlineMethods } = await import("@/lib/payments/payments-data.server");
  const methods = await availableOnlineMethods();
  const ok =
    input.paymentMethod === "eft"
      ? methods.eft !== null
      : input.paymentMethod === "cash"
        ? methods.inStore
        : methods[input.paymentMethod];
  if (!ok) throw friendlyMemberError(new Error("payment_method_unsupported"));
  await assertMethodAllowed(input.deliveryMethod);
  await endExpiredSales(null);
  return unwrap(
    await supabaseAdmin.rpc("checkout_place_order", {
      p_user_id: userId,
      p_items: toRpcItems(input.items),
      p_contact_name: input.contactName,
      p_contact_phone: input.contactPhone,
      p_delivery_method: input.deliveryMethod,
      p_address_id: input.addressId as string,
      p_payment_method: input.paymentMethod,
      p_expected_total: input.expectedTotal,
      p_notes: input.notes,
      p_idempotency_key: input.key,
      ...(input.storeId ? { p_store: input.storeId } : {}),
    }),
  ) as unknown as PlacedOrder;
}
