import type { PickedCustomer } from "./CustomerPicker";
import type { CartLine, DiscountInput, TenderRow } from "./pos-logic";

/**
 * The till's basket, kept in this browser so a tab switch, a refresh or a crash does not lose a sale being rung up.
 * One basket per till session. Prices and stock are refreshed when it comes back, and the server still works out
 * every total, so an old basket can never sell at an old price.
 */
export type SavedBasket = {
  lines: CartLine[];
  tenders: TenderRow[];
  customer: PickedCustomer | null;
  waiver: { id: string; customerName: string } | null;
  orderDiscount?: DiscountInput | undefined;
  discountReason: string;
  cashReceived: string;
  /** The key of the last attempt, so sending the same basket again after a reload can never record a second sale. */
  attempt: { sig: string; key: string } | null;
  /** True when a sale was sent and no answer came back. */
  unconfirmed: boolean;
};

const PREFIX = "cannaplug.till.basket.";
const KEEP_MS = 36 * 60 * 60 * 1000;

const isBasket = (v: unknown): v is SavedBasket => {
  if (!v || typeof v !== "object") return false;
  const b = v as Partial<SavedBasket>;
  return (
    Array.isArray(b.lines) &&
    b.lines.every(
      (l) =>
        typeof l?.product?.id === "string" &&
        typeof l.product.name === "string" &&
        typeof l.product.price_rand === "number" &&
        typeof l.quantity === "number",
    ) &&
    Array.isArray(b.tenders) &&
    b.tenders.every((t) => typeof t?.rowId === "string" && typeof t.amount === "string") &&
    typeof b.discountReason === "string" &&
    typeof b.cashReceived === "string"
  );
};

export function loadBasket(sessionId: string): SavedBasket | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + sessionId);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isBasket(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBasket(sessionId: string, basket: SavedBasket): void {
  try {
    const empty =
      basket.lines.length === 0 &&
      basket.tenders.length === 0 &&
      !basket.customer &&
      !basket.waiver &&
      !basket.orderDiscount;
    if (empty) window.localStorage.removeItem(PREFIX + sessionId);
    else
      window.localStorage.setItem(
        PREFIX + sessionId,
        JSON.stringify({ ...basket, savedAt: Date.now() }),
      );
  } catch {
    /* storage full or blocked: the basket still works, it just is not remembered */
  }
}

export function forgetBasket(sessionId: string): void {
  try {
    window.localStorage.removeItem(PREFIX + sessionId);
  } catch {
    /* ignore */
  }
}

/** Baskets left behind by tills that were closed are dropped after a day and a half. */
export function forgetOldBaskets(now = Date.now()): void {
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (!k.startsWith(PREFIX)) continue;
      let savedAt = 0;
      try {
        savedAt = Number(JSON.parse(window.localStorage.getItem(k) ?? "{}")?.savedAt) || 0;
      } catch {
        /* unreadable: drop it */
      }
      if (now - savedAt > KEEP_MS) window.localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

/** Did the request fail on the way (so the sale may have gone through), rather than being refused by the server? */
export const lostOnTheWay = (e: unknown): boolean =>
  e instanceof TypeError ||
  (e instanceof Error &&
    /failed to fetch|network|load failed|timed? ?out|aborted|50[234]/i.test(e.message));
