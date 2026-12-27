import type { AdminOrderStatus } from "@/lib/admin-data.server";

const transitions: Record<AdminOrderStatus, AdminOrderStatus[]> = {
  awaiting_payment: ["cancelled"], // confirmation only comes from a verified payment
  confirmed: ["packing", "cancelled"],
  packing: ["ready"],
  ready: ["out_for_delivery"],
  out_for_delivery: ["completed"],
  completed: [],
  cancelled: [],
};
/** In-store pickup orders go ready -> completed (collected); the database enforces the same rule. */
export const isPickup = (method: string | null | undefined) => method === "collection";
export function nextStatuses(
  status: string,
  method: string | null | undefined,
): AdminOrderStatus[] {
  if (isPickup(method) && status === "ready") return ["completed"];
  return (transitions[status as AdminOrderStatus] ?? []).filter(
    (s) => !(status === "awaiting_payment" && s === "confirmed"),
  );
}
export const statusLabel = (status: string) =>
  status.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const statusVariant = (status: string) =>
  status === "completed" ? "default" : status === "cancelled" ? "destructive" : "secondary";

/* ---- new look ---- */
export type OrderFilter = "all" | "pack" | "ready" | "confirm" | "completed" | "cancelled";
/** The three working stages staff act on, then the two finished ones. Every status is in exactly one (tested). */
export const orderStage = (status: string): Exclude<OrderFilter, "all"> =>
  status === "confirmed" || status === "packing"
    ? "pack"
    : status === "ready" || status === "out_for_delivery"
      ? "ready"
      : status === "completed"
        ? "completed"
        : status === "cancelled"
          ? "cancelled"
          : "confirm";
export const orderPill = (
  status: string,
  paymentMethod?: string | null,
): { tone: "green" | "amber" | "gold" | "red" | "blue" | "grey"; label: string } => {
  switch (status) {
    case "confirmed":
      return { tone: "amber", label: "To pack" };
    case "packing":
      return { tone: "amber", label: "Packing" };
    case "ready":
      return { tone: "blue", label: "Ready" };
    case "out_for_delivery":
      return { tone: "blue", label: "Out for delivery" };
    case "completed":
      return { tone: "green", label: "Completed" };
    case "cancelled":
      return { tone: "red", label: "Cancelled" };
    default:
      return {
        tone: "gold",
        label:
          paymentMethod === "eft"
            ? "EFT to confirm"
            : paymentMethod === "cash" || paymentMethod === "in_store"
              ? "Pay in store"
              : "Awaiting payment",
      };
  }
};
const PAY: Record<string, string> = {
  card: "PayFast",
  payfast: "PayFast",
  paypal: "PayPal",
  eft: "EFT",
  cash: "Pay in store",
  in_store: "Pay in store",
};
export const payLabel = (m: string | null | undefined) => (m ? (PAY[m] ?? m) : "Not chosen");
/** How far along the order is, for the progress bar: paid, packing, ready, handed over. */
export const orderSteps = (method: string | null | undefined) => [
  "Paid",
  "Packing",
  "Ready",
  isPickup(method) ? "Collected" : "Delivered",
];
export const stepsDone = (status: string) =>
  ({ confirmed: 1, packing: 2, ready: 3, out_for_delivery: 3, completed: 4 })[status] ?? 0;
export const nextLabel = (status: string, method: string | null | undefined) =>
  ({
    packing: "Start packing",
    ready: "Mark as ready",
    out_for_delivery: "Send out for delivery",
    completed: isPickup(method) ? "Mark as collected" : "Mark as delivered",
    cancelled: "Cancel order",
  })[status] ?? statusLabel(status);
