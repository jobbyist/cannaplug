import { Gift, Pencil, X } from "lucide-react";
import { Initials, Pill, type Tone } from "@/components/admin/shell/kit";
import { CARD, useBringIntoView } from "@/components/admin/shell/look";
import { Button } from "@/components/ui/button";
import { statusLabel } from "@/lib/account-lifecycle";
import type { listCustomersFn } from "@/lib/admin.functions";
import { rand } from "@/lib/cart";

export type CustomerRow = Awaited<ReturnType<typeof listCustomersFn>>["rows"][number];

const tone = (s: string): Tone =>
  s === "deletion_requested" ? "red" : s === "deactivated" ? "grey" : "green";

/** Members in the redesigned admin: tap one to see the details and actions beside the list. */
export function CustomersList({
  rows,
  selectedId,
  showStore,
  onSelect,
  empty,
}: {
  rows: CustomerRow[];
  selectedId: string | null;
  showStore: boolean;
  onSelect: (id: string) => void;
  empty: string | null;
}) {
  if (empty)
    return (
      <p className="border-t border-border p-8 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  return (
    <>
      <table className="hidden w-full border-t border-border text-left text-sm @xl:table">
        <thead>
          <tr>
            <th scope="col">Member</th>
            {showStore && <th scope="col">Signed up at</th>}
            <th scope="col" className="text-right">
              Purchases
            </th>
            <th scope="col" className="text-right">
              Spend
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const on = c.id === selectedId;
            return (
              <tr
                key={c.id}
                onClick={() => onSelect(c.id)}
                className={`cursor-pointer border-t border-border ${on ? "bg-[#F3FAF5] dark:bg-primary/20" : "hover:bg-muted/60"}`}
              >
                <td>
                  <button
                    type="button"
                    aria-expanded={on}
                    className="flex items-center gap-3 text-left"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(c.id);
                    }}
                  >
                    <Initials name={c.full_name} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{c.full_name ?? "Unnamed"}</span>
                      <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {c.phone ?? c.email ?? "No contact details"}
                      </span>
                    </span>
                  </button>
                </td>
                {showStore && <td>{c.store_name ?? "Not recorded"}</td>}
                <td className="text-right">{c.order_count}</td>
                <td className="whitespace-nowrap text-right font-bold">{rand(c.spend_rand)}</td>
                <td>
                  <Pill tone={tone(c.account_status)}>{statusLabel(c.account_status)}</Pill>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="divide-y divide-border border-t border-border @xl:hidden" aria-label="Members">
        {rows.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              aria-expanded={c.id === selectedId}
              onClick={() => onSelect(c.id)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${c.id === selectedId ? "bg-[#F3FAF5] dark:bg-primary/20" : ""}`}
            >
              <Initials name={c.full_name} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.full_name ?? "Unnamed"}</span>
                <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {c.phone ?? c.email ?? "No contact details"}
                </span>
                {c.account_status !== "active" && (
                  <Pill tone={tone(c.account_status)} className="mt-1">
                    {statusLabel(c.account_status)}
                  </Pill>
                )}
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-bold">{rand(c.spend_rand)}</span>
                <span className="block text-xs text-muted-foreground">
                  {c.order_count} purchase{Number(c.order_count) === 1 ? "" : "s"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CustomerDetail({
  c,
  onClose,
  onUsername,
  onDelete,
  onLoyalty,
}: {
  c: CustomerRow;
  onClose: () => void;
  onUsername?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
  onLoyalty?: (() => void) | undefined;
}) {
  const ref = useBringIntoView<HTMLElement>(c.id);
  const name = c.full_name ?? "Unnamed";
  const facts: [string, string][] = [
    ["Email", c.email ?? "None"],
    ["Phone", c.phone ?? "None"],
    [
      "Member since",
      new Date(c.member_since).toLocaleDateString("en-ZA", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Johannesburg",
      }),
    ],
    ["Signed up at", c.store_name ?? "Not recorded"],
  ];
  return (
    <aside
      ref={ref}
      aria-label={`Details for ${name}`}
      className={`${CARD} admin-stick order-first min-w-0 scroll-mt-4 p-5 @4xl:order-none`}
    >
      <div className="flex items-start gap-3">
        <Initials name={c.full_name} className="h-11 w-11 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{name}</p>
          <p className="text-xs text-muted-foreground">
            {c.username ? `@${c.username}` : "No username"}
          </p>
          {c.account_status !== "active" && (
            <Pill tone={tone(c.account_status)} className="mt-1">
              {statusLabel(c.account_status)}
            </Pill>
          )}
        </div>
        <button
          type="button"
          aria-label="Close member"
          onClick={onClose}
          className="-mr-1 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted"
        >
          <X size={16} />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-center">
        {(
          [
            [String(c.order_count), "purchases"],
            [rand(c.spend_rand), "spent"],
          ] as const
        ).map(([v, l]) => (
          <div key={l} className="rounded-xl bg-muted/60 px-2 py-2.5">
            <p className="font-display text-base font-bold">{v}</p>
            <p className="text-xs text-muted-foreground">{l}</p>
          </div>
        ))}
      </div>
      <dl className="my-4 divide-y divide-border text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-muted-foreground">{k}</dt>
            <dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-2">
        {onLoyalty && (
          <Button variant="secondary" className="w-full" onClick={onLoyalty}>
            <Gift size={16} /> Points and rewards
          </Button>
        )}
        {onUsername && (
          <Button
            variant="outline"
            className="w-full"
            aria-label={`Change username for ${c.full_name ?? "this member"}`}
            onClick={onUsername}
          >
            <Pencil size={14} /> Change username
          </Button>
        )}
        {onDelete && (
          <Button
            variant="outline"
            className="w-full text-destructive"
            aria-label={`Delete account for ${c.full_name ?? "this member"}`}
            onClick={onDelete}
          >
            Delete account
          </Button>
        )}
      </div>
    </aside>
  );
}
