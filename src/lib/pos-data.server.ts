import type { Json } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertRole } from "@/lib/admin-data.server";
import { assertPosOpen } from "@/lib/commerce-suspension.server";
import { endExpiredSales } from "@/lib/sale-expiry.server";
import { availabilityForStores, resolveStoreScope, resolveWriteStore } from "@/lib/stores.server";

/**
 * POS data layer. Every mutation goes through a SECURITY DEFINER PostgreSQL function that
 * re-derives prices, totals and stock in the database; nothing here (or in the browser) supplies
 * or is trusted for a price, total, stock level or actor. The actor id always comes from the
 * authenticated server-function context.
 */

export type TenderMethod = "cash" | "card" | "eft" | "paypal";

export type PosTenderInput = {
  method: TenderMethod;
  amount: string;
  reference?: string | undefined;
};
export type PosDiscountInput = { kind: "percent" | "amount"; value: string };
export type PosItemInput =
  | {
      product_id: string;
      quantity: number;
      discount?: PosDiscountInput | undefined;
      /** A loyalty reward code: one unit of this product is free, paid for in points. */
      reward?: string | undefined;
    }
  | {
      /**
       * A custom item for this sale only (8 Nov 2026): typed name and price, never saved as a product and never
       * stock. The database validates both and audits the sale.
       */
      custom: { name: string; price: string };
      quantity: number;
      discount?: PosDiscountInput | undefined;
    };

export type PosCatalogItem = {
  id: string;
  slug: string;
  name: string;
  category: string;
  subcategory: string | null;
  strain_type: string | null;
  unit: string | null;
  price_rand: number;
  /** Set while the product is on sale: the normal price, shown struck through. price_rand is what is charged. */
  regular_price_rand: number | null;
  sale_ends_at: string | null;
  /** Weighed products are counted in grams; Outdoor flower moves in 5 g batches (see sale-step). */
  sold_by_weight: boolean;
  requires_waiver: boolean;
  weight_step_g: number;
  available: number;
};

const ERROR_MESSAGES: Record<string, string> = {
  waiver_required: "This sale includes a dab hit. A signed waiver is needed first.",
  waiver_invalid: "That waiver cannot be used",
  insufficient_stock: "Not enough stock available",
  tender_mismatch: "Tenders must add up exactly to the sale total",
  session_closed: "This till session is closed",
  session_not_yours: "This till session belongs to another cashier",
  session_not_found: "Till session not found",
  drawer_already_open: "That drawer already has an open session",
  drawer_unavailable: "That drawer is not available",
  payment_reference_in_use:
    "That card or EFT reference was already used on another payment. Each payment needs its own slip or bank reference.",
  idempotency_conflict:
    "This request was already submitted with different details — refresh and retry",
  product_unavailable: "A product in the basket is no longer available",
  over_refund: "Refund exceeds what was sold or tendered",
  refund_mismatch: "Refund payouts must add up to the refund total",
  invalid_sale_state: "This sale can no longer be changed that way",
  reason_required: "A reason is required",
  invalid_tenders: "Invalid tender details",
  invalid_items: "Invalid basket",
  invalid_discount: "That discount is not valid",
  discount_too_large: "That discount is more than the amount it applies to",
  discount_reason_required: "Give a reason for the discount",
  invalid_batch_size: "Outdoor flower is sold in batches of 5 g",
  insufficient_tubes: "The member needs 10 returned tubes for a free pre-roll",
  reward_needs_member: "Attach the member to use a reward",
  reward_not_eligible: "That product is not covered by the reward",
  reward_unavailable: "That reward is not available",
  insufficient_points: "The member does not have enough points for that reward",
  staff_attach_not_allowed:
    "You cannot attach that staff member. Managers and admins can attach any staff member; a budtender can attach other budtenders, but not themselves",
  invalid_amount: "Invalid amount",
  invalid_input: "Check the details and try again",
  expense_not_found: "That expense was not found",
  drawer_name_taken: "This store already has a till with that name. Choose another name.",
  already_voided: "That expense was already removed",
  forbidden: "You do not have permission for this action",
  not_pending: "Nothing to approve on that session",
  isolation_level: "Server configuration error (transaction isolation)",
  purchase_limit_exceeded: "This customer has reached today's purchase limit",
};

/** Turns a PostgreSQL `code: detail` exception into a safe, human message (detail kept when useful). */
export function friendlyPosError(err: unknown): Error {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err && "message" in err
        ? String((err as { message: unknown }).message)
        : String(err);
  // A reused card or EFT reference trips a unique index (one slip must never be counted twice); say so plainly.
  const pgCode =
    typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
  if (
    /pos_tenders_reference_uidx|pos_refund_payouts_reference_uidx/.test(raw) ||
    (pgCode === "23505" && /reference/i.test(raw))
  )
    return new Error(ERROR_MESSAGES["payment_reference_in_use"]!);
  const code = /^([a-z_]+)(?::|$)/.exec(raw)?.[1];
  if (code && ERROR_MESSAGES[code]) {
    const detail = raw.slice(code.length + 1).trim();
    const showDetail = [
      "insufficient_stock",
      "tender_mismatch",
      "over_refund",
      "refund_mismatch",
      "invalid_sale_state",
      "purchase_limit_exceeded",
      "invalid_amount",
      "invalid_input",
      "waiver_invalid",
    ].includes(code);
    return new Error(
      showDetail && detail ? `${ERROR_MESSAGES[code]} (${detail})` : ERROR_MESSAGES[code]!,
    );
  }
  if (/permission denied/i.test(raw))
    return new Error("You do not have permission for this action");
  return new Error("The action could not be completed. Please retry.");
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw friendlyPosError(res.error);
  return res.data as T;
}

const CATALOG_COLUMNS =
  "id,slug,name,category,subcategory,strain_type,unit,price_rand,regular_price_rand,sale_ends_at,sale_online_only,sold_by_weight,requires_waiver,weight_step_g";

/** Active products as the till sees them, with live availability. */
function toCatalog(
  products: {
    id: string;
    slug: string;
    name: string;
    category: string;
    subcategory: string | null;
    strain_type: string | null;
    unit: string | null;
    price_rand: number | string;
    regular_price_rand: number | string | null;
    sale_ends_at: string | null;
    sale_online_only: boolean;
    sold_by_weight: boolean;
    requires_waiver: boolean;
    weight_step_g: number | string;
  }[],
  availabilityRows: { product_id: string | null; available: number | null }[],
): PosCatalogItem[] {
  const availability = new Map(availabilityRows.map((a) => [a.product_id, a.available]));
  return products.map(({ sale_online_only, ...p }) => {
    // An online-only sale is not offered at the till: show (and charge) the regular price, with no sale.
    const hidden = sale_online_only && p.regular_price_rand != null;
    return {
      ...p,
      weight_step_g: Number(p.weight_step_g),
      price_rand: Number(hidden ? p.regular_price_rand : p.price_rand),
      regular_price_rand:
        hidden || p.regular_price_rand == null ? null : Number(p.regular_price_rand),
      sale_ends_at: hidden ? null : p.sale_ends_at,
      available: availability.get(p.id) ?? 0,
    };
  });
}

/**
 * Manager+: the catalogue for the Demo till. Read-only by design: no session, no expiry sweep, no audit row.
 * The Demo till keeps its basket and "sales" in the browser only; nothing it does reaches the database.
 */
export async function getDemoTillCatalog(userId: string) {
  await assertRole(userId, "manager");
  const [availabilityRes, productsRes] = await Promise.all([
    supabaseAdmin.from("inventory_availability").select("product_id,available"),
    supabaseAdmin
      .from("products")
      .select(CATALOG_COLUMNS)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
  ]);
  for (const r of [availabilityRes, productsRes]) if (r.error) throw friendlyPosError(r.error);
  return { catalog: toCatalog(productsRes.data ?? [], availabilityRes.data ?? []) };
}

export type PosCustomerHit = {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  is_staff: boolean;
  /** The member's ID status (provisional = imported from the previous platform), null for staff without one. */
  id_status?: string | null;
  can_attach: boolean;
  blocked_reason: string | null;
};

/** The till's customer search: members and staff (flagged), found in the database. Read-only. */
export async function searchPosCustomers(
  userId: string,
  search: string,
): Promise<PosCustomerHit[]> {
  await assertRole(userId, "budtender");
  const { data, error } = await supabaseAdmin.rpc("pos_customer_search", {
    p_actor: userId,
    p_search: search,
    p_limit: 6,
  });
  if (error) throw friendlyPosError(error);
  return (data ?? []) as unknown as PosCustomerHit[];
}

export type PosCustomerRewards = {
  points: number;
  rewards: {
    code: string;
    name: string;
    points_cost: number;
    grade: string;
    categories: string[];
  }[];
};

/** A member's points and the rewards on offer, for the till. Read-only. */
export async function getPosCustomerRewards(
  userId: string,
  customerId: string,
): Promise<PosCustomerRewards> {
  await assertRole(userId, "budtender");
  const { data, error } = await supabaseAdmin.rpc("pos_customer_rewards", {
    p_actor: userId,
    p_customer: customerId,
  });
  if (error) throw friendlyPosError(error);
  return data as unknown as PosCustomerRewards;
}

export async function getPosOverview(userId: string, storeId: string | null = null) {
  const role = await assertRole(userId, "budtender");
  const isManager = role === "manager" || role === "admin";
  await endExpiredSales(userId);

  const storeIds = await resolveStoreScope(userId, storeId);
  const [drawersRes, openRes, productsRes] = await Promise.all([
    supabaseAdmin
      .from("cash_drawers")
      .select("id,name,location,is_active,store_id")
      .in("store_id", storeIds)
      .order("name"),
    supabaseAdmin
      .from("pos_sessions")
      .select("id,drawer_id,opened_by,opened_at,opening_float")
      .eq("status", "open"),
    supabaseAdmin
      .from("products")
      .select(CATALOG_COLUMNS)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
  ]);
  for (const r of [drawersRes, openRes, productsRes]) if (r.error) throw friendlyPosError(r.error);

  const storeNames = new Map<string, string>();
  if (new Set((drawersRes.data ?? []).map((d) => d.store_id)).size > 1) {
    const names = await supabaseAdmin.from("stores").select("id,name").in("id", storeIds);
    if (names.error) throw friendlyPosError(names.error);
    for (const s of names.data) storeNames.set(s.id, s.name);
  }

  // Only tills at the stores in view, so one store's sales never show while working in the other.
  const myDrawerIds = new Set((drawersRes.data ?? []).map((d) => d.id));
  const openSessions = (openRes.data ?? []).filter((s) => myDrawerIds.has(s.drawer_id));
  const mySession = openSessions.find((s) => s.opened_by === userId) ?? null;

  // The till sells from its own store, so the stock shown is that store's (or, with no till open, the stores in view).
  const sessionStore = mySession
    ? ((drawersRes.data ?? []).find((d) => d.id === mySession.drawer_id)?.store_id ?? null)
    : null;
  const stock = await availabilityForStores(sessionStore ? [sessionStore] : storeIds);
  const catalog = toCatalog(productsRes.data ?? [], stock);

  let sales: PosSaleView[] = [];
  let sessionSummary: { salesCount: number; salesTotal: number } | null = null;
  if (mySession) {
    sales = await loadSales(
      supabaseAdmin
        .from("pos_sales")
        .select("*")
        .eq("session_id", mySession.id)
        .order("created_at", { ascending: false })
        .limit(50),
    );
    const live = sales.filter((s) => s.status !== "voided");
    sessionSummary = {
      salesCount: live.length,
      salesTotal: live.reduce((sum, s) => sum + s.total, 0),
    };
  }

  // Till expenses and discounts so far (not expected cash: the count stays blind).
  let sessionCashup: {
    expenses: {
      id: string;
      amount: number;
      category: string;
      description: string;
      created_at: string;
      mine: boolean;
    }[];
    expensesTotal: number;
    discountsTotal: number;
  } | null = null;
  if (mySession) {
    const [exp, disc] = await Promise.all([
      supabaseAdmin
        .from("pos_session_expenses")
        .select("id,amount,category,description,created_at,created_by")
        .eq("session_id", mySession.id)
        .is("voided_at", null)
        .order("created_at", { ascending: true }),
      supabaseAdmin
        .from("pos_sales")
        .select("discount_rand")
        .eq("session_id", mySession.id)
        .neq("status", "voided"),
    ]);
    if (exp.error) throw friendlyPosError(exp.error);
    if (disc.error) throw friendlyPosError(disc.error);
    const expenses = (exp.data ?? []).map((e) => ({
      id: e.id,
      amount: Number(e.amount),
      category: e.category,
      description: e.description,
      created_at: e.created_at,
      mine: e.created_by === userId,
    }));
    sessionCashup = {
      expenses,
      expensesTotal: expenses.reduce((t, e) => t + e.amount, 0),
      discountsTotal: (disc.data ?? []).reduce((t, r) => t + Number(r.discount_rand ?? 0), 0),
    };
  }

  // The float each free drawer should start with: what was left after the last close's bank deposit.
  const carried = new Map<string, number>();
  {
    const { data, error } = await supabaseAdmin
      .from("pos_sessions")
      .select("drawer_id,float_carried,closed_at")
      .eq("status", "closed")
      .not("float_carried", "is", null)
      .order("closed_at", { ascending: false })
      .limit(200);
    if (error) throw friendlyPosError(error);
    for (const r of data ?? [])
      if (!carried.has(r.drawer_id)) carried.set(r.drawer_id, Number(r.float_carried));
  }

  let pendingApprovals: {
    id: string;
    drawer_name: string;
    closed_at: string | null;
    expected_cash: number;
    actual_cash: number;
    variance: number;
    closed_by: string | null;
    cashier_name: string | null;
  }[] = [];
  if (isManager) {
    const { data, error } = await supabaseAdmin
      .from("pos_sessions")
      .select("id,drawer_id,closed_at,expected_cash,actual_cash,variance,closed_by,opened_by")
      .eq("approval_status", "pending")
      .in("drawer_id", [...myDrawerIds])
      .order("closed_at", { ascending: false })
      .limit(20);
    if (error) throw friendlyPosError(error);
    const names = new Map((drawersRes.data ?? []).map((d) => [d.id, d.name]));
    const cashierIds = [...new Set((data ?? []).map((s) => s.opened_by))];
    const profiles = cashierIds.length
      ? ((await supabaseAdmin.from("profiles").select("id,full_name").in("id", cashierIds)).data ??
        [])
      : [];
    const pn = new Map(profiles.map((p) => [p.id, p.full_name]));
    pendingApprovals = (data ?? []).map((s) => ({
      id: s.id,
      drawer_name: names.get(s.drawer_id) ?? "Drawer",
      closed_at: s.closed_at,
      expected_cash: Number(s.expected_cash ?? 0),
      actual_cash: Number(s.actual_cash ?? 0),
      variance: Number(s.variance ?? 0),
      closed_by: s.closed_by,
      cashier_name: pn.get(s.opened_by) ?? null,
    }));
  }

  return {
    role,
    isManager,
    drawers: (drawersRes.data ?? []).map((d) => ({
      ...d,
      // Shown only when tills of more than one store are on offer, so a till is not opened at the wrong store.
      store_name: storeNames.get(d.store_id) ?? null,
      in_use: openSessions.some((s) => s.drawer_id === d.id),
      carried_float: carried.get(d.id) ?? null,
    })),
    // Expected cash is deliberately NOT exposed while a session is open (blind count).
    mySession: mySession
      ? {
          id: mySession.id,
          drawer_id: mySession.drawer_id,
          opened_at: mySession.opened_at,
          opening_float: Number(mySession.opening_float),
        }
      : null,
    sessionSummary,
    sessionCashup,
    sales,
    catalog,
    pendingApprovals,
  };
}

export type PosSaleView = {
  id: string;
  receipt_number: string;
  status: string;
  total: number;
  created_at: string;
  customer_id: string | null;
  /** The staff rate was applied (the customer on the sale is a staff member). */
  staff_purchase: boolean;
  items: {
    id: string;
    product_name: string;
    quantity: number;
    refunded_quantity: number;
    unit_price_rand: number;
    line_total: number;
  }[];
  tenders: { method: string; amount: number }[];
};

async function loadSales(
  query: PromiseLike<{
    data:
      | {
          id: string;
          receipt_number: string;
          status: string;
          total: number;
          created_at: string;
          customer_id: string | null;
          staff_purchase: boolean;
        }[]
      | null;
    error: { message: string } | null;
  }>,
): Promise<PosSaleView[]> {
  const { data, error } = await query;
  if (error) throw friendlyPosError(error);
  const rows = data ?? [];
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [items, tenders] = await Promise.all([
    supabaseAdmin
      .from("pos_sale_items")
      .select("id,sale_id,product_name,quantity,refunded_quantity,unit_price_rand,line_total")
      .in("sale_id", ids),
    supabaseAdmin.from("pos_tenders").select("sale_id,method,amount").in("sale_id", ids),
  ]);
  if (items.error) throw friendlyPosError(items.error);
  if (tenders.error) throw friendlyPosError(tenders.error);
  return rows.map((r) => ({
    id: r.id,
    receipt_number: r.receipt_number,
    status: r.status,
    total: Number(r.total),
    created_at: r.created_at,
    customer_id: r.customer_id,
    staff_purchase: r.staff_purchase,
    items: (items.data ?? [])
      .filter((i) => i.sale_id === r.id)
      .map((i) => ({
        id: i.id,
        product_name: i.product_name,
        quantity: i.quantity,
        refunded_quantity: i.refunded_quantity,
        unit_price_rand: Number(i.unit_price_rand),
        line_total: Number(i.line_total),
      })),
    tenders: (tenders.data ?? [])
      .filter((t) => t.sale_id === r.id)
      .map((t) => ({ method: t.method, amount: Number(t.amount) })),
  }));
}

/** A receipt from the stores in view only. */
export async function findPosSale(
  userId: string,
  receipt: string,
  storeId: string | null = null,
): Promise<PosSaleView | null> {
  await assertRole(userId, "manager");
  const stores = await resolveStoreScope(userId, storeId);
  const sales = await loadSales(
    supabaseAdmin
      .from("pos_sales")
      .select("*")
      .eq("receipt_number", receipt.trim().toUpperCase())
      .in("store_id", stores)
      .limit(1),
  );
  return sales[0] ?? null;
}

export async function posOpenSession(
  userId: string,
  drawerId: string,
  openingFloat: string,
  key: string,
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_open_session", {
      p_actor: userId,
      p_drawer_id: drawerId,
      p_opening_float: Number(openingFloat),
      p_idempotency_key: key,
    }),
  );
}

export async function posCloseSession(
  userId: string,
  sessionId: string,
  actualCash: string,
  cashDeposited: string,
  note: string | undefined,
  key: string,
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_close_session", {
      p_actor: userId,
      p_session_id: sessionId,
      p_actual_cash: Number(actualCash),
      p_cash_deposited: Number(cashDeposited),
      p_note: note ?? null,
      p_idempotency_key: key,
    }),
  );
}

export const EXPENSE_CATEGORIES = [
  "supplies",
  "cleaning",
  "transport",
  "food",
  "maintenance",
  "stock",
  "other",
] as const;

export async function posAddExpense(
  userId: string,
  sessionId: string,
  amount: string,
  category: (typeof EXPENSE_CATEGORIES)[number],
  description: string,
  key: string,
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_add_expense", {
      p_actor: userId,
      p_session_id: sessionId,
      p_amount: Number(amount),
      p_category: category,
      p_description: description,
      p_idempotency_key: key,
    }),
  );
}

export async function posVoidExpense(
  userId: string,
  expenseId: string,
  reason: string,
  key: string,
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_void_expense", {
      p_actor: userId,
      p_expense_id: expenseId,
      p_reason: reason,
      p_idempotency_key: key,
    }),
  );
}

export async function posReviewSession(
  userId: string,
  sessionId: string,
  approve: boolean,
  note: string,
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_review_session", {
      p_actor: userId,
      p_session_id: sessionId,
      p_approve: approve,
      p_note: note,
    }),
  );
}

export type SaleResult = {
  sale_id: string;
  receipt_number: string;
  total: number;
  subtotal?: number;
  discount?: number;
  replayed?: boolean;
  items: {
    product_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    is_custom?: boolean;
  }[];
  tenders: { method: string; amount: number; reference: string | null }[];
};

export type LoyaltyOutcome = {
  accrued: boolean;
  points?: number;
  reason?: string;
  pending?: boolean;
};

/**
 * Completes a sale, THEN accrues loyalty. Accrual runs only after pos_complete_sale has returned,
 * i.e. after its transaction committed. It is idempotent, so retries (and replayed duplicate
 * requests) can call it freely; a failure never fails or rolls back the sale.
 */
export async function posCompleteSale(
  userId: string,
  input: {
    sessionId: string;
    items: PosItemInput[];
    tenders: PosTenderInput[];
    customerId: string | null;
    orderDiscount?: PosDiscountInput | null;
    discountReason?: string | null;
    key: string;
    /** A signed dab waiver, needed only when the basket has a product marked requires_waiver. */
    waiverId?: string | null;
  },
) {
  await assertPosOpen();
  await endExpiredSales(userId);
  const waiverId = await claimWaiverIfNeeded(userId, input);
  let sale: SaleResult;
  try {
    sale = await runCompleteSale(userId, input);
  } catch (err) {
    // The sale did not happen: free the waiver so the customer does not have to sign again.
    if (waiverId)
      await supabaseAdmin.rpc("dab_waiver_release", {
        p_actor: userId,
        p_waiver_id: waiverId,
        p_key: input.key,
      });
    throw err;
  }
  if (waiverId) {
    try {
      unwrap(
        await supabaseAdmin.rpc("dab_waiver_link_sale", {
          p_actor: userId,
          p_waiver_id: waiverId,
          p_key: input.key,
          p_sale_id: sale.sale_id,
        }),
      );
    } catch (err) {
      // The sale is committed and must not fail; the waiver stays claimed for this sale key.
      console.error("Waiver could not be linked to its sale", {
        saleId: sale.sale_id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return finishSale(sale, input.customerId);
}

/** A dab hit in the basket needs a valid waiver; claiming it also makes it good for this one sale only. */
async function claimWaiverIfNeeded(
  userId: string,
  input: { items: PosItemInput[]; key: string; waiverId?: string | null },
): Promise<string | null> {
  const ids = [...new Set(input.items.flatMap((i) => ("product_id" in i ? [i.product_id] : [])))];
  if (ids.length === 0) return null;
  const { data, error } = await supabaseAdmin
    .from("products")
    .select("id")
    .in("id", ids)
    .eq("requires_waiver", true);
  if (error) throw friendlyPosError(error);
  if (!data || data.length === 0) return null;
  if (!input.waiverId) throw new Error(ERROR_MESSAGES["waiver_required"]!);
  unwrap(
    await supabaseAdmin.rpc("dab_waiver_claim", {
      p_actor: userId,
      p_waiver_id: input.waiverId,
      p_key: input.key,
    }),
  );
  return input.waiverId;
}

async function runCompleteSale(
  userId: string,
  input: {
    sessionId: string;
    items: PosItemInput[];
    tenders: PosTenderInput[];
    customerId: string | null;
    orderDiscount?: PosDiscountInput | null;
    discountReason?: string | null;
    key: string;
  },
): Promise<SaleResult> {
  return unwrap(
    await supabaseAdmin.rpc("pos_complete_sale", {
      p_actor: userId,
      p_session_id: input.sessionId,
      p_items: input.items.map((i) =>
        "custom" in i
          ? {
              custom: { name: i.custom.name, price: i.custom.price },
              quantity: i.quantity,
              ...(i.discount ? { discount: i.discount } : {}),
            }
          : {
              product_id: i.product_id,
              quantity: i.quantity,
              ...(i.discount ? { discount: i.discount } : {}),
              ...(i.reward ? { reward: i.reward } : {}),
            },
      ),
      p_tenders: input.tenders.map((t) => ({
        method: t.method,
        amount: t.amount,
        ...(t.reference ? { reference: t.reference } : {}),
      })),
      p_customer_id: input.customerId,
      p_idempotency_key: input.key,
      p_order_discount: input.orderDiscount ?? null,
      p_discount_reason: input.discountReason ?? null,
    }),
  ) as unknown as SaleResult;
}

async function finishSale(sale: SaleResult, customerId: string | null) {
  let loyalty: LoyaltyOutcome = { accrued: false, reason: "no_customer" };
  if (customerId) {
    try {
      loyalty = unwrap(
        await supabaseAdmin.rpc("accrue_pos_loyalty", { p_sale_id: sale.sale_id }),
      ) as unknown as LoyaltyOutcome;
    } catch (err) {
      // The sale is committed and must not fail. Accrual is idempotent and is retried by the
      // maintenance job (accrue_missing_pos_loyalty), so record the failure for operators instead.
      console.error("POS loyalty accrual failed after commit; retry job will credit it", {
        saleId: sale.sale_id,
        error: err instanceof Error ? err.message : String(err),
      });
      loyalty = { accrued: false, pending: true };
    }
  }
  return { sale, loyalty };
}

export async function posVoidSale(userId: string, saleId: string, reason: string, key: string) {
  return unwrap(
    await supabaseAdmin.rpc("pos_void_sale", {
      p_actor: userId,
      p_sale_id: saleId,
      p_reason: reason,
      p_idempotency_key: key,
    }),
  );
}

export async function posRefundSale(
  userId: string,
  input: {
    saleId: string;
    sessionId: string;
    items: { sale_item_id: string; quantity: number }[];
    payouts: { method: TenderMethod; amount: string; reference?: string | undefined }[];
    reason: string;
    restock: boolean;
    key: string;
  },
) {
  return unwrap(
    await supabaseAdmin.rpc("pos_refund_sale", {
      p_actor: userId,
      p_sale_id: input.saleId,
      p_session_id: input.sessionId,
      p_items: input.items,
      p_payouts: input.payouts.map((p) => ({
        method: p.method,
        amount: p.amount,
        ...(p.reference ? { reference: p.reference } : {}),
      })),
      p_reason: input.reason,
      p_restock: input.restock,
      p_idempotency_key: input.key,
    }),
  );
}

export async function listBatches(
  userId: string,
  productId: string,
  storeId: string | null = null,
) {
  await assertRole(userId, "manager");
  const scope = await resolveStoreScope(userId, storeId);
  const { data, error } = await supabaseAdmin
    .from("inventory_batches")
    .select("id,batch_code,qty_on_hand,qty_held,expires_at,received_at,store_id")
    .eq("product_id", productId)
    .in("store_id", scope)
    .order("expires_at", { ascending: true, nullsFirst: false })
    .order("received_at");
  if (error) throw friendlyPosError(error);
  return (data ?? []).map((b) => ({ ...b, available: b.qty_on_hand - b.qty_held }));
}

export async function receiveStock(
  userId: string,
  input: {
    productId: string;
    batchCode: string;
    quantity: number;
    expiresAt: string | null;
    unitCost: string | null;
    notes: string | null;
    key: string;
    storeId?: string | null | undefined;
  },
) {
  const store = await resolveWriteStore(userId, input.storeId);
  return unwrap(
    await supabaseAdmin.rpc("receive_stock", {
      p_actor: userId,
      p_product_id: input.productId,
      p_batch_code: input.batchCode,
      p_quantity: input.quantity,
      p_expires_at: input.expiresAt,
      p_unit_cost: input.unitCost === null ? null : Number(input.unitCost),
      p_notes: input.notes,
      p_idempotency_key: input.key,
      p_store: store,
    }),
  );
}

export async function adjustStock(
  userId: string,
  input: { batchId: string; delta: number; reason: string; key: string },
) {
  return unwrap(
    await supabaseAdmin.rpc("adjust_stock", {
      p_actor: userId,
      p_batch_id: input.batchId,
      p_delta: input.delta,
      p_reason: input.reason,
      p_idempotency_key: input.key,
    }),
  );
}

export async function upsertDrawer(
  userId: string,
  input: {
    drawerId: string | null;
    name: string;
    location: string | null;
    isActive: boolean;
    storeId?: string | null;
  },
) {
  if (!input.drawerId && !input.storeId) {
    await assertRole(userId, "budtender");
    if ((await resolveStoreScope(userId, null)).length > 1)
      throw new Error("Choose the store at the top of the page first, then add its till.");
  }
  return unwrap(
    await supabaseAdmin.rpc("pos_upsert_drawer", {
      p_actor: userId,
      p_drawer_id: input.drawerId,
      p_name: input.name,
      p_location: input.location,
      p_is_active: input.isActive,
      p_store: input.storeId ?? null,
    } as never),
  );
}
