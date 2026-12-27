import { useCallback, useEffect, useState } from "react";
import { PanelHead, Pill, Segments, StatStrip, type Tone } from "@/components/admin/shell/kit";
import { CARD, shortWhen, useNewLook } from "@/components/admin/shell/look";
import { payLabel } from "@/components/admin/orders/orders-logic";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rand } from "@/lib/cart";
import { useStoredStoreId } from "@/lib/store-scope";
import { PayfastAccountCard } from "./PayfastAccountCard";
import { EftDetailsCard } from "./EftDetailsCard";
import {
  approveEftFn,
  getPaymentsOverviewFn,
  rejectEftFn,
  setManualFxRateFn,
  updateFxSettingsFn,
} from "@/lib/payments.functions";

type Overview = Awaited<ReturnType<typeof getPaymentsOverviewFn>>;

const money = (amount: number, currency: string) =>
  currency === "ZAR" ? rand(Number(amount)) : `US$${Number(amount).toFixed(2)}`;
const statusVariant = (s: string) =>
  s === "succeeded"
    ? "default"
    : s === "review" || s === "needs_refund" || s === "failed"
      ? "destructive"
      : "secondary";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-ZA", { dateStyle: "short", timeStyle: "short" });

/** Manager-only. Server functions and the database enforce the role; this panel is a convenience. */
export function PaymentsPanel() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [margin, setMargin] = useState("4");
  const [manualRate, setManualRate] = useState("");

  const isNew = useNewLook();
  const [filter, setFilter] = useState<"all" | "action" | "received" | "failed">("all");
  const storeId = useStoredStoreId();
  const load = useCallback(async () => {
    try {
      const o = await getPaymentsOverviewFn({ data: { storeId } });
      setData(o);
      setMargin(String(o.settings.fxMarginPercent));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payments.");
    }
  }, [storeId]);
  useEffect(() => void load(), [load]);

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setNote(null);
    try {
      await fn();
      setNote(done);
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  };

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error} (Payments are visible to managers and admins.)
      </p>
    );
  if (!data) return <p className="text-sm text-muted-foreground">Loading payments…</p>;

  const pending = data.transactions.filter((t) => t.status === "pending_approval");
  const attention = data.transactions.filter(
    (t) => t.status === "review" || t.status === "needs_refund",
  );
  const fx = data.fx;
  const fxLive = fx && new Date(fx.valid_until) > new Date();

  const noteBox = note && (
    <p role="status" className="rounded-md bg-muted px-3 py-2 text-xs">
      {note}
    </p>
  );
  const providers = (
    <div className="rounded-xl border border-border bg-card p-4 text-xs">
      <p className="mb-1 font-bold uppercase text-muted-foreground">Providers</p>
      <p>
        PayFast: <b>{data.configured.card ? "live" : "not configured"}</b>
      </p>
      {data.configured.card && (
        <p className="text-muted-foreground">
          {data.configured.cardOnsite
            ? "Paid in a PayFast window on our checkout"
            : "Paid on PayFast's own page"}
        </p>
      )}
      <ul
        className="my-1 ml-3 list-disc text-muted-foreground"
        aria-label="PayFast payment options"
      >
        {(data.configured.cardOnsite
          ? ["Card", "Instant EFT", "Masterpass"]
          : ["Card", "Instant EFT", "Apple Pay", "Google Pay"]
        ).map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      {(data.diagnostics ?? []).map((d) => (
        <p key={d} role="alert" className="my-1 text-destructive">
          {d}
        </p>
      ))}
      <p>
        PayPal: <b>{data.configured.paypal ? "configured" : "not configured"}</b>
      </p>
      <p>
        Bank transfer (EFT): <b>{data.eft ? "shown at checkout" : "hidden"}</b>
      </p>
      <p>
        Refused webhooks (24h): <b>{data.rejectionsLast24h}</b>
      </p>
    </div>
  );
  const rateCard = (
    <div className="rounded-xl border border-border bg-card p-4 text-xs">
      <p className="mb-1 font-bold uppercase text-muted-foreground">
        PayPal exchange rate (ZAR per US$1)
      </p>
      <p>
        {fx ? (
          <>
            <b>R{Number(fx.rate).toFixed(4)}</b> ·{" "}
            {fxLive ? (
              "valid until " + when(fx.valid_until)
            ) : (
              <span className="text-destructive">expired</span>
            )}{" "}
            · {fx.source}
          </>
        ) : (
          "No rate yet — it is fetched live when a member starts a PayPal payment."
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          Mode
          <select
            className="h-9 rounded-md border border-input bg-background px-2"
            value={data.settings.fxMode}
            onChange={(e) =>
              void act(
                "fxmode",
                () =>
                  updateFxSettingsFn({
                    data: {
                      mode: e.target.value as "live" | "manual",
                      marginPercent: Number(margin),
                    },
                  }),
                "Exchange-rate mode updated.",
              )
            }
          >
            <option value="live">Live market rate</option>
            <option value="manual">Manual only</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Margin %
          <Input
            className="w-20"
            inputMode="decimal"
            value={margin}
            onChange={(e) => setMargin(e.target.value)}
          />
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={busy === "margin" || !(Number(margin) >= 0 && Number(margin) <= 10)}
          onClick={() =>
            void act(
              "margin",
              () =>
                updateFxSettingsFn({
                  data: { mode: data.settings.fxMode, marginPercent: Number(margin) },
                }),
              "Margin saved.",
            )
          }
        >
          Save margin
        </Button>
        <label className="flex flex-col gap-1">
          Manual rate
          <Input
            className="w-24"
            inputMode="decimal"
            placeholder="e.g. 17.20"
            value={manualRate}
            onChange={(e) => setManualRate(e.target.value)}
          />
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={busy === "rate" || !(Number(manualRate) >= 5 && Number(manualRate) <= 60)}
          onClick={() =>
            void act(
              "rate",
              () => setManualFxRateFn({ data: { rate: Number(manualRate), validHours: 24 } }),
              "Manual rate set for 24 hours.",
            )
          }
        >
          Set for 24h
        </Button>
      </div>
      <p className="mt-2 text-muted-foreground">
        The member is charged slightly more US$ than the market rate suggests (the margin) to cover
        PayPal&apos;s conversion spread.
      </p>
      {fx && fxLive && (
        <p className="mt-2">
          Rate card:{" "}
          {[250, 500, 1000, 2500].map((zar, i) => (
            <span key={zar}>
              {i > 0 && " · "}
              {rand(zar)} → <b>US${(Math.ceil((zar / Number(fx.rate)) * 100) / 100).toFixed(2)}</b>
            </span>
          ))}
        </p>
      )}
    </div>
  );
  const eftDetails = (
    <EftDetailsCard
      current={data.eft}
      onSaved={(m) => {
        setNote(m);
        void load();
      }}
    />
  );
  const pendingBox = pending.length > 0 && (
    <section>
      <h2 className="mb-2 font-display text-sm font-bold uppercase">
        EFT awaiting second approval
      </h2>
      <div className="flex flex-col gap-2">
        {pending.map((t) => (
          <div
            key={t.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-xs"
          >
            <span>
              <b>{t.order_number}</b> · {money(t.expected_amount, t.expected_currency)} · ref{" "}
              {t.provider_ref} · {when(t.created_at)}
            </span>
            <span className="flex gap-2">
              <Button
                size="sm"
                disabled={busy === t.id}
                onClick={() =>
                  void act(
                    t.id,
                    () => approveEftFn({ data: { transactionId: t.id } }),
                    "EFT approved.",
                  )
                }
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === t.id}
                onClick={() => {
                  const reason = window.prompt("Reason for rejecting this EFT?");
                  if (reason && reason.trim().length >= 3)
                    void act(
                      t.id,
                      () => rejectEftFn({ data: { transactionId: t.id, reason: reason.trim() } }),
                      "EFT rejected.",
                    );
                }}
              >
                Reject
              </Button>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[0.7rem] text-muted-foreground">
        You cannot approve an EFT you recorded yourself (dual control from R
        {data.settings.eftThreshold.toLocaleString("en-ZA")}).
      </p>
    </section>
  );
  const attentionBox = attention.length > 0 && (
    <section>
      <h2 className="mb-2 font-display text-sm font-bold uppercase text-destructive">
        Needs attention
      </h2>
      <ul className="flex flex-col gap-2 text-xs">
        {attention.map((t) => (
          <li key={t.id} className="rounded-xl border border-destructive/40 bg-destructive/5 p-3">
            <b>{t.order_number}</b> · {t.provider} · {money(t.expected_amount, t.expected_currency)}{" "}
            · <Badge variant="destructive">{t.status.replace("_", " ")}</Badge> ·{" "}
            {t.failure_reason ?? ""}
            {t.received_amount != null && (
              <>
                {" "}
                · received {money(t.received_amount, t.received_currency ?? t.expected_currency)}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );

  if (isNew) {
    const pay = (t: string): { tone: Tone; label: string } =>
      t === "succeeded"
        ? { tone: "green", label: "Received" }
        : t === "pending_approval"
          ? { tone: "gold", label: "Waiting for approval" }
          : t === "review"
            ? { tone: "red", label: "Needs review" }
            : t === "needs_refund"
              ? { tone: "red", label: "Needs refund" }
              : t === "failed" || t === "cancelled" || t === "expired"
                ? { tone: "grey", label: t === "failed" ? "Failed" : "Not finished" }
                : { tone: "grey", label: t.replaceAll("_", " ") };
    const group = (t: string) =>
      t === "succeeded"
        ? "received"
        : t === "pending_approval" || t === "review" || t === "needs_refund"
          ? "action"
          : t === "failed" || t === "cancelled" || t === "expired"
            ? "failed"
            : "other";
    const rows = data.transactions.filter((t) => filter === "all" || group(t.status) === filter);
    return (
      <div className="grid gap-4">
        <PanelHead line="Online and EFT payments, PayFast payouts and the PayPal rate">
          <Button size="sm" variant="outline" className="h-10" onClick={() => void load()}>
            Refresh
          </Button>
        </PanelHead>
        {noteBox}
        <StatStrip
          label="Payments at a glance"
          items={[
            {
              label: "EFT to approve",
              value: pending.length,
              hint: pending.length
                ? money(
                    pending.reduce((n, t) => n + Number(t.expected_amount), 0),
                    pending[0]!.expected_currency,
                  )
                : "nothing waiting",
              tone: pending.length ? "gold" : "grey",
            },
            {
              label: "Needs review",
              value: attention.length,
              hint: attention.length ? "check before packing" : "all clear",
              tone: attention.length ? "red" : "grey",
            },
            {
              label: "PayPal rate",
              value: fx ? `R${Number(fx.rate).toFixed(2)}` : "Not set",
              hint: fx
                ? fxLive
                  ? `per US$1, ${data.settings.fxMarginPercent}% margin`
                  : "expired"
                : "fetched on the first payment",
              tone: fx && !fxLive ? "amber" : "grey",
            },
            {
              label: "Refused notices, 24 h",
              value: data.rejectionsLast24h,
              hint: "from payment providers",
              tone: data.rejectionsLast24h ? "amber" : "grey",
            },
          ]}
        />
        {pendingBox}
        {attentionBox}
        <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section className={`${CARD} min-w-0 overflow-hidden`} aria-label="Payments">
            <div className="p-3">
              <Segments
                label="Filter payments"
                value={filter}
                onChange={setFilter}
                items={[
                  { id: "all", label: "All" },
                  {
                    id: "action",
                    label: "Action needed",
                    count: pending.length + attention.length,
                  },
                  { id: "received", label: "Received" },
                  { id: "failed", label: "Failed" },
                ]}
              />
            </div>
            {rows.length === 0 ? (
              <p className="border-t border-border p-8 text-center text-sm text-muted-foreground">
                {data.transactions.length ? "No payments here." : "No payment attempts yet."}
              </p>
            ) : (
              <>
                <table className="hidden w-full border-t border-border text-left text-sm @xl:table">
                  <thead>
                    <tr>
                      <th scope="col">Order</th>
                      <th scope="col">Method</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t) => {
                      const s = pay(t.status);
                      return (
                        <tr key={t.id} className="border-t border-border">
                          <td>
                            <span className="block font-semibold">{t.order_number}</span>
                            <span className="block text-xs text-muted-foreground">
                              {shortWhen(t.created_at)}
                            </span>
                          </td>
                          <td>
                            {payLabel(t.provider)}
                            {t.mode !== "live" && (
                              <span className="block text-xs text-muted-foreground">{t.mode}</span>
                            )}
                          </td>
                          <td>
                            <Pill tone={s.tone}>{s.label}</Pill>
                          </td>
                          <td className="whitespace-nowrap text-right font-bold">
                            {money(t.expected_amount, t.expected_currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <ul className="divide-y divide-border border-t border-border @xl:hidden">
                  {rows.map((t) => {
                    const s = pay(t.status);
                    return (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{t.order_number}</span>
                          <span className="block text-xs text-muted-foreground">
                            {shortWhen(t.created_at)}, {payLabel(t.provider)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="mb-1 block font-bold">
                            {money(t.expected_amount, t.expected_currency)}
                          </span>
                          <Pill tone={s.tone}>{s.label}</Pill>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
          <div className="grid min-w-0 gap-4">
            {providers}
            {rateCard}
          </div>
        </div>
        {data.configured.card && <PayfastAccountCard />}
        {eftDetails}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-xl font-extrabold uppercase">Payments</h1>
      {noteBox}
      {data.configured.card && <PayfastAccountCard />}
      <section className="grid gap-3 sm:grid-cols-3">
        {providers}
        <div className="grid sm:col-span-2">{rateCard}</div>
      </section>
      {eftDetails}
      {pendingBox}
      {attentionBox}
      <section>
        <h2 className="mb-2 font-display text-sm font-bold uppercase">Recent payment attempts</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="p-2">When</th>
                <th className="p-2">Order</th>
                <th className="p-2">Method</th>
                <th className="p-2">Mode</th>
                <th className="p-2">Expected</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.map((t) => (
                <tr key={t.id} className="border-t border-border">
                  <td className="p-2">{when(t.created_at)}</td>
                  <td className="p-2 font-semibold">{t.order_number}</td>
                  <td className="p-2">{t.provider}</td>
                  <td className="p-2">{t.mode}</td>
                  <td className="p-2">{money(t.expected_amount, t.expected_currency)}</td>
                  <td className="p-2">
                    <Badge variant={statusVariant(t.status)}>{t.status.replace("_", " ")}</Badge>
                  </td>
                </tr>
              ))}
              {data.transactions.length === 0 && (
                <tr>
                  <td className="p-3 text-muted-foreground" colSpan={6}>
                    No payment attempts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
