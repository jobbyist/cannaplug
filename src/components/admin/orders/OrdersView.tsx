import { useMemo, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { StaffBadge } from "@/components/StaffBadge";
import { PanelHead, Pill, Segments } from "@/components/admin/shell/kit";
import { CARD, shortWhen } from "@/components/admin/shell/look";
import { Button } from "@/components/ui/button";
import { rand } from "@/lib/cart";
import { formatQty } from "@/lib/qty";
import type { AdminOrder, AdminOrderStatus } from "@/lib/admin-data.server";
import {
  nextLabel,
  nextStatuses,
  orderPill,
  orderStage,
  orderSteps,
  payLabel,
  stepsDone,
  type OrderFilter,
} from "./orders-logic";

type Row = Pick<
  AdminOrder,
  | "id"
  | "order_number"
  | "customer_name"
  | "status"
  | "payment_method"
  | "total_rand"
  | "created_at"
  | "staff_purchase"
> & { items?: { quantity: number; product_name: string }[] };

const FILTERS: { id: OrderFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pack", label: "To pack" },
  { id: "ready", label: "Ready" },
  { id: "confirm", label: "To confirm" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

/** Orders in the redesigned admin: filters with counts, a table on a laptop, cards on a phone. */
export function OrdersList({
  orders,
  selectedId,
  onSelect,
  onLoadMore,
  showArchived,
  onToggleArchived,
}: {
  orders: Row[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onLoadMore?: (() => Promise<void>) | undefined;
  showArchived: boolean;
  onToggleArchived?: ((show: boolean) => void) | undefined;
}) {
  const [filter, setFilter] = useState<OrderFilter>("all");
  const counts = useMemo(() => {
    const c = { pack: 0, ready: 0, confirm: 0, completed: 0, cancelled: 0 };
    for (const o of orders) c[orderStage(o.status)]++;
    return c;
  }, [orders]);
  const rows = filter === "all" ? orders : orders.filter((o) => orderStage(o.status) === filter);
  const line =
    [
      counts.pack && `${counts.pack} to pack`,
      counts.ready && `${counts.ready} ready`,
      counts.confirm && `${counts.confirm} to confirm`,
    ]
      .filter(Boolean)
      .join(", ") || "Nothing waiting";
  return (
    <div className="grid min-w-0 content-start gap-3">
      <PanelHead line={line}>
        {onToggleArchived && (
          <Button
            size="sm"
            variant="outline"
            className="h-10"
            aria-pressed={showArchived}
            onClick={() => onToggleArchived(!showArchived)}
          >
            {showArchived ? "Hide archived" : "Show archived"}
          </Button>
        )}
      </PanelHead>
      <Segments
        label="Filter orders"
        value={filter}
        onChange={setFilter}
        items={FILTERS.filter(
          (f) => f.id === "all" || f.id === filter || counts[f.id as keyof typeof counts] > 0,
        ).map((f) => ({
          ...f,
          ...(f.id === "pack" || f.id === "ready" || f.id === "confirm"
            ? { count: counts[f.id] }
            : {}),
        }))}
      />
      {rows.length === 0 ? (
        <p className={`${CARD} p-8 text-center text-sm text-muted-foreground`}>No orders here.</p>
      ) : (
        <>
          <div className={`${CARD} hidden overflow-hidden @xl:block`}>
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const p = orderPill(o.status, o.payment_method);
                  const on = o.id === selectedId;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onSelect(o.id)}
                      className={`cursor-pointer border-t border-border ${on ? "bg-[#F3FAF5] dark:bg-primary/20" : "hover:bg-muted/60"}`}
                    >
                      <td className="font-semibold">
                        <button
                          type="button"
                          className="flex items-center gap-2 whitespace-nowrap text-left"
                          aria-expanded={on}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(o.id);
                          }}
                        >
                          {o.order_number}
                          {o.staff_purchase && <StaffBadge />}
                        </button>
                      </td>
                      <td>
                        <span className="block font-medium">{o.customer_name ?? "Guest"}</span>
                        <span className="block text-xs text-muted-foreground">
                          {shortWhen(o.created_at)}
                        </span>
                      </td>
                      <td>{payLabel(o.payment_method)}</td>
                      <td>
                        <Pill tone={p.tone}>{p.label}</Pill>
                      </td>
                      <td className="whitespace-nowrap text-right font-bold">
                        {rand(o.total_rand)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-3 @xl:hidden" aria-label="Orders">
            {rows.map((o) => {
              const p = orderPill(o.status, o.payment_method);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    aria-expanded={o.id === selectedId}
                    onClick={() => onSelect(o.id)}
                    className={`${CARD} w-full p-4 text-left ${o.id === selectedId ? "ring-2 ring-primary" : ""}`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <Pill tone={p.tone}>{p.label}</Pill>
                      <span className="text-base font-bold">{rand(o.total_rand)}</span>
                    </span>
                    <span className="mt-2 flex items-center gap-2 font-semibold">
                      {o.customer_name ?? "Guest"}
                      {o.staff_purchase && <StaffBadge />}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {o.order_number} · {shortWhen(o.created_at)}, {payLabel(o.payment_method)}
                    </span>
                    {!!o.items?.length && (
                      <span className="mt-1.5 line-clamp-2 block text-sm">
                        {o.items
                          .map((i) => `${formatQty(i.quantity)} × ${i.product_name}`)
                          .join(", ")}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {onLoadMore && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => void onLoadMore()}
        >
          Load older orders
        </Button>
      )}
    </div>
  );
}

/** Top of an open order: number, status, close button and how far along it is. */
export function OrderHead({
  order,
  onClose,
}: {
  order: AdminOrder;
  onClose?: (() => void) | undefined;
}) {
  const p = orderPill(order.status, order.payment_method);
  const steps = orderSteps(order.delivery_method);
  const done = stepsDone(order.status);
  return (
    <div className="mb-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 whitespace-nowrap font-semibold">
            {order.order_number}
            {order.staff_purchase && <StaffBadge />}
          </p>
          <p className="text-xs text-muted-foreground">
            {[order.customer_name ?? "Customer", order.contact_phone].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Pill tone={p.tone}>{p.label}</Pill>
        {onClose && (
          <button
            type="button"
            aria-label="Close order"
            onClick={onClose}
            className="-mr-1 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {order.status !== "cancelled" && (
        <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Progress">
          {steps.map((s, i) => (
            <li
              key={s}
              className="text-center text-xs text-muted-foreground"
              {...(i === done - 1 ? { "aria-current": "step" as const } : {})}
            >
              <span
                className={`mb-1 block h-1.5 rounded-full ${i < done ? "bg-[#16A34A]" : "bg-muted"}`}
              />
              {s}
              {i < done && <span className="sr-only"> done</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The next step as one clear button; cancelling is the quiet red one under it. */
export function OrderActions({
  order,
  onTransition,
}: {
  order: AdminOrder;
  onTransition: (id: string, status: AdminOrderStatus) => Promise<void>;
}): ReactNode {
  const [busy, setBusy] = useState(false);
  const next = nextStatuses(order.status, order.delivery_method);
  const go = async (s: AdminOrderStatus) => {
    setBusy(true);
    try {
      await onTransition(order.id, s);
    } finally {
      setBusy(false);
    }
  };
  if (!next.length)
    return <p className="text-xs text-muted-foreground">Nothing left to do on this order.</p>;
  return (
    <div className="grid gap-2">
      {[...next]
        .sort((a, b) => Number(a === "cancelled") - Number(b === "cancelled"))
        .map((s) =>
          s === "cancelled" ? (
            <Button
              key={s}
              variant="outline"
              className="w-full text-destructive"
              disabled={busy}
              onClick={() => void go(s)}
            >
              Cancel order
            </Button>
          ) : (
            <Button key={s} className="w-full" disabled={busy} onClick={() => void go(s)}>
              <Check size={16} /> {nextLabel(s, order.delivery_method)}
            </Button>
          ),
        )}
    </div>
  );
}
