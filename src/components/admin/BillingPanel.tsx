import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CircleCheck,
  ExternalLink,
  Link2,
  MoreVertical,
  MessageCircle,
  Pause,
  Play,
  Settings2,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PanelHead, Pill, Segments, StatStrip, type Tone } from "@/components/admin/shell/kit";
import { CARD, useNewLook } from "@/components/admin/shell/look";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { atLeast, type StaffRole } from "@/lib/admin-nav";
import { notifyAdminTabs } from "@/lib/admin-sync";
import {
  CONTACT_WEBMASTER_MESSAGE,
  DEACTIVATE_WARNING,
  DOMAIN_MANAGE_MESSAGE,
  daysUntil,
  dueLabel,
  formatDay,
  formatMoney,
  isPaidStatus,
  nextBillingDate,
  todaySast,
  type BillingAccount,
  type BillingPaymentRow,
  type BillingStatus,
} from "@/lib/billing";
import {
  listBillingFn,
  recordManualPaymentFn,
  setBillingLinkFn,
  setBillingStatusFn,
} from "@/lib/billing.functions";

type Data = { accounts: BillingAccount[]; payments: BillingPaymentRow[] };
type Change = { account: BillingAccount; to: "paused" | "cancelled" | "active" };

const LOGOS: Record<string, string> = {
  whatsapp: "/billing/meta-whatsapp.png",
  "email-push": "/billing/resend.png",
  "supabase-platform": "/billing/supabase.png",
  "godaddy-domain": "/billing/godaddy.png",
  "shopify-admin-api": "/billing/shopify.png",
  "payfast-gateway": "/billing/payfast.png",
  "verifynow-id": "/billing/verifynow.png",
  "vercel-hosting": "/billing/vercel.svg",
};

const STATUS_LABEL: Record<BillingStatus, string> = {
  active: "Active",
  paused: "Paused",
  cancelled: "Cancelled",
  pending: "Pending activation",
};
const STATUS_CLASS: Record<BillingStatus, string> = {
  active: "border-transparent bg-primary/15 text-primary",
  paused: "border-transparent bg-accent/25 text-foreground",
  cancelled: "border-transparent bg-destructive/10 text-destructive",
  pending: "border-transparent bg-muted text-muted-foreground",
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const when = (iso: string) => formatDay(todaySast(new Date(iso)));

function AccountLogo({ account }: { account: BillingAccount }) {
  const src = LOGOS[account.slug];
  return (
    <div className="grid h-14 w-28 shrink-0 place-items-center rounded-lg border border-border bg-white p-1.5">
      {src ? (
        <img src={src} alt={account.provider} className="max-h-11 max-w-[6.25rem] object-contain" />
      ) : (
        <span className="text-center text-[0.65rem] font-bold leading-tight text-[#4B5563]">
          {account.provider}
        </span>
      )}
    </div>
  );
}

function PayControl({
  account,
  paid,
  onManage,
}: {
  account: BillingAccount;
  paid: boolean;
  onManage: () => void;
}) {
  const off = account.status === "paused" || account.status === "cancelled";
  // VerifyNow is paid through the developer: no pay button here, only how to reach them.
  if (account.payment_kind === "payfast_form")
    return (
      <Button size="sm" variant="outline" onClick={onManage}>
        <MessageCircle size={14} /> Contact webmaster
      </Button>
    );
  if (account.payment_kind === "manage")
    return (
      <Button size="sm" variant="outline" onClick={onManage}>
        <Settings2 size={14} /> Manage
      </Button>
    );
  if (account.payment_kind === "link" && account.payment_url) {
    if (off)
      return (
        <Button size="sm" disabled title="Resume this account to pay">
          Pay now
        </Button>
      );
    return (
      <Button asChild size="sm">
        <a href={account.payment_url} target="_blank" rel="noopener noreferrer">
          Pay now <ExternalLink size={14} />
        </a>
      </Button>
    );
  }
  if (account.payment_note)
    return (
      <Button size="sm" disabled>
        {account.payment_note}
      </Button>
    );
  return (
    <span className="text-xs text-muted-foreground">
      {paid ? "Paid. Nothing due now." : "No payment needed"}
    </span>
  );
}

/** Admins and managers track, pay, pause and cancel the recurring service costs. */
export function BillingPanel({ role }: { role: StaffRole | null }) {
  const qc = useQueryClient();
  const isAdmin = atLeast(role, "admin");
  const q = useQuery<Data>({ queryKey: ["admin", "billing"], queryFn: () => listBillingFn() });
  const [change, setChange] = useState<Change | null>(null);
  const [ack, setAck] = useState(false);
  const [reason, setReason] = useState("");
  const [linkFor, setLinkFor] = useState<BillingAccount | null>(null);
  const [manage, setManage] = useState<BillingAccount | null>(null);
  const [paypal, setPaypal] = useState<string | null>(null);
  const today = todaySast();
  const [linkUrl, setLinkUrl] = useState("");
  const [paidFor, setPaidFor] = useState<BillingAccount | null>(null);
  // Read fresh each time the dialog opens, so a tab left open past midnight never offers a stale latest date.
  const [paidMax, setPaidMax] = useState(() => todaySast());
  const [paidForm, setPaidForm] = useState({
    amount: "",
    currency: "USD" as "ZAR" | "USD",
    date: "",
    note: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    // Back from PayPal: /admin?paypal=pending#billing (or cancelled).
    const v = new URLSearchParams(window.location.search).get("paypal");
    setPaypal(v === "pending" || v === "cancelled" ? v : null);
  }, []);
  const keys = useRef(new Map<string, string>());
  const keyFor = (k: string) => {
    if (!keys.current.has(k)) keys.current.set(k, crypto.randomUUID());
    return keys.current.get(k)!;
  };

  const status = useMutation({
    mutationFn: (v: { c: Change; reason: string }) =>
      setBillingStatusFn({
        data: {
          slug: v.c.account.slug,
          status: v.c.to,
          reason: v.reason || null,
          key: keyFor(`${v.c.account.slug}:${v.c.to}:${v.reason}`),
        },
      }),
    onSuccess: async (r, v) => {
      keys.current.clear();
      setError(null);
      setMessage(
        r.changed
          ? `${v.c.account.name} is now ${STATUS_LABEL[v.c.to].toLowerCase()}. The developer has been emailed to action it with the provider.`
          : `${v.c.account.name} was already ${STATUS_LABEL[v.c.to].toLowerCase()}.`,
      );
      setChange(null);
      await qc.invalidateQueries({ queryKey: ["admin", "billing"] });
      notifyAdminTabs("any");
    },
    onError: (e) => {
      setMessage(null);
      setError(errMsg(e));
      setChange(null);
    },
  });

  const link = useMutation({
    mutationFn: (v: { slug: string; url: string }) =>
      setBillingLinkFn({
        data: { slug: v.slug, url: v.url || null, key: keyFor(`link:${v.slug}:${v.url}`) },
      }),
    onSuccess: async () => {
      keys.current.clear();
      setError(null);
      setMessage("Payment link saved.");
      setLinkFor(null);
      await qc.invalidateQueries({ queryKey: ["admin", "billing"] });
    },
    onError: (e) => {
      setMessage(null);
      setError(errMsg(e));
    },
  });

  const manual = useMutation({
    mutationFn: (v: { account: BillingAccount; form: typeof paidForm }) =>
      recordManualPaymentFn({
        data: {
          slug: v.account.slug,
          amountCents: Math.round(Number(v.form.amount.replace(/[\s,]/g, "")) * 100),
          currency: v.form.currency,
          paidOn: v.form.date,
          note: v.form.note.trim(),
          key: keyFor(`manual:${v.account.slug}:${JSON.stringify(v.form)}`),
        },
      }),
    onSuccess: async (_r, v) => {
      keys.current.clear();
      setError(null);
      setMessage(`${v.account.name} is marked as paid and added to the billing history.`);
      setPaidFor(null);
      await qc.invalidateQueries({ queryKey: ["admin", "billing"] });
      notifyAdminTabs("any");
    },
    onError: (e) => {
      setMessage(null);
      setError(errMsg(e));
    },
  });
  const openPaid = (a: BillingAccount) => {
    setError(null);
    setMessage(null);
    const fresh = todaySast();
    setPaidMax(fresh);
    setPaidForm({
      amount: "",
      currency: /\$/.test(a.amount_text) ? "USD" : "ZAR",
      date: fresh,
      note: "",
    });
    setPaidFor(a);
  };
  const paidAmountOk =
    /^\d{1,7}([.,]\d{1,2})?$/.test(paidForm.amount.trim()) &&
    Number(paidForm.amount.replace(",", ".")) > 0;

  const open = (account: BillingAccount, to: Change["to"]) => {
    setAck(false);
    setReason("");
    setError(null);
    setMessage(null);
    setChange({ account, to });
  };
  const deactivating = change && change.to !== "active";
  const lastPaid = (id: string) =>
    q.data?.payments.find((p) => p.account_id === id && isPaidStatus(p.status));
  const nextDue = (a: BillingAccount) => (a.status === "active" ? nextBillingDate(a, today) : null);
  const dueTomorrow = (q.data?.accounts ?? []).filter((a) => {
    const d = nextDue(a);
    return d !== null && daysUntil(d, today) === 1;
  });
  const isNew = useNewLook();
  const [view, setView] = useState<"services" | "history">("services");
  const openLink = (a: BillingAccount) => {
    setLinkUrl(a.payment_url ?? "");
    setError(null);
    setLinkFor(a);
  };
  const nameOf = (id: string) => q.data?.accounts.find((a) => a.id === id)?.name ?? "Service";

  return (
    <div className="grid gap-5">
      <h1 className="font-display text-xl font-extrabold uppercase">Billing</h1>
      <PanelHead line="What Cannaplug pays its service providers" />
      <p className={isNew ? "hidden" : "text-xs text-muted-foreground"}>
        Track, pay and manage the fixed recurring costs for Cannaplug's service providers. Pausing
        or cancelling here is recorded and emailed to the developer; it does not change anything at
        the provider.
      </p>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-xs">
          {message}
        </p>
      )}

      {paypal === "pending" && (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-xs">
          Thanks, your PayPal subscription is being confirmed. The payment appears in the billing
          history below once PayPal confirms it.
        </p>
      )}
      {paypal === "cancelled" && (
        <p role="status" className="rounded-md bg-muted px-3 py-2 text-xs">
          The PayPal subscription was cancelled before it was approved. Nothing was charged.
        </p>
      )}
      {dueTomorrow.length > 0 && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md bg-accent/25 px-3 py-2 text-xs font-semibold"
        >
          <CalendarClock size={14} className="mt-0.5 shrink-0" />
          Due tomorrow: {dueTomorrow.map((a) => a.name).join(", ")}
        </p>
      )}
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading billing accounts…</p>}
      {q.isError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errMsg(q.error)}
        </p>
      )}

      {isNew ? (
        q.data && (
          <BillingServices
            data={q.data}
            today={today}
            isAdmin={isAdmin}
            view={view}
            onView={setView}
            nextDue={nextDue}
            lastPaid={lastPaid}
            nameOf={nameOf}
            onManage={setManage}
            onPaid={openPaid}
            onLink={openLink}
            onStatus={open}
          />
        )
      ) : (
        <>
          <ul className="grid gap-4 @3xl:grid-cols-2">
            {q.data?.accounts.map((a) => {
              const paid = lastPaid(a.id);
              const next = nextDue(a);
              const canChange = a.status !== "pending";
              return (
                <li
                  key={a.id}
                  data-testid={`billing-${a.slug}`}
                  className="grid grid-rows-[auto_1fr_auto] gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <AccountLogo account={a} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-sm font-bold uppercase leading-tight">
                          {a.name}
                        </h2>
                        <Badge className={STATUS_CLASS[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.beneficiary || a.provider}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div>
                      <dt className="font-semibold text-muted-foreground">Amount</dt>
                      <dd className="mt-0.5 font-semibold">{a.amount_text || "—"}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-muted-foreground">Billing schedule</dt>
                      <dd className="mt-0.5">{a.schedule_text || "—"}</dd>
                    </div>
                    {next && (
                      <div className="col-span-2">
                        <dt className="font-semibold text-muted-foreground">Next billing</dt>
                        <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                          <span data-testid={`next-${a.slug}`}>
                            {formatDay(next)} ({dueLabel(daysUntil(next, today))})
                          </span>
                          {daysUntil(next, today) === 1 && (
                            <Badge className="border-transparent bg-accent/30 text-foreground">
                              Due tomorrow
                            </Badge>
                          )}
                        </dd>
                      </div>
                    )}
                    {paid && (
                      <div className="col-span-2">
                        <dt className="font-semibold text-muted-foreground">
                          Last confirmed payment
                        </dt>
                        <dd className="mt-0.5">
                          {formatMoney(paid.amount_cents, paid.currency)} on {when(paid.created_at)}
                        </dd>
                      </div>
                    )}
                    {a.status_reason && a.status !== "active" && (
                      <div className="col-span-2">
                        <dt className="font-semibold text-muted-foreground">Reason</dt>
                        <dd className="mt-0.5">{a.status_reason}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-3">
                    <PayControl account={a} paid={!!paid && !!next} onManage={() => setManage(a)} />
                    <div className="flex flex-wrap gap-2">
                      {isAdmin && a.status === "active" && (
                        <Button size="sm" variant="outline" onClick={() => openPaid(a)}>
                          <CircleCheck size={14} /> Mark as paid
                        </Button>
                      )}
                      {isAdmin &&
                        a.payment_kind !== "payfast_form" &&
                        a.payment_kind !== "manage" && (
                          <Button size="sm" variant="ghost" onClick={() => openLink(a)}>
                            <Link2 size={14} /> Link
                          </Button>
                        )}
                      {canChange && a.payment_kind !== "manage" && a.status === "active" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => open(a, "paused")}>
                            <Pause size={14} /> Pause
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => open(a, "cancelled")}>
                            <XCircle size={14} /> Cancel
                          </Button>
                        </>
                      )}
                      {canChange && a.payment_kind !== "manage" && a.status === "paused" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => open(a, "active")}>
                            <Play size={14} /> Resume
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => open(a, "cancelled")}>
                            <XCircle size={14} /> Cancel
                          </Button>
                        </>
                      )}
                      {canChange && a.payment_kind !== "manage" && a.status === "cancelled" && (
                        <Button size="sm" variant="outline" onClick={() => open(a, "active")}>
                          <Play size={14} /> Reactivate
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <section
            className="rounded-xl border border-border bg-card p-4 sm:p-5"
            aria-label="Billing history"
          >
            <h2 className="mb-3 font-display text-sm font-bold uppercase">Billing history</h2>
            {q.data && q.data.payments.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No payments yet. Payments appear here once Payfast or PayPal confirms them, or when
                an admin marks a bill as paid.
              </p>
            )}
            {q.data && q.data.payments.length > 0 && (
              <ul className="divide-y divide-border text-xs">
                {q.data.payments.slice(0, 25).map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
                  >
                    <span className="min-w-0 flex-1 font-semibold">{nameOf(p.account_id)}</span>
                    <span className="text-muted-foreground">
                      {when(p.created_at)} ·{" "}
                      {p.provider === "paypal"
                        ? "PayPal"
                        : p.provider === "manual"
                          ? "Manual"
                          : "Payfast"}
                    </span>
                    <span className="font-semibold">{formatMoney(p.amount_cents, p.currency)}</span>
                    <Badge
                      className={isPaidStatus(p.status) ? STATUS_CLASS.active : STATUS_CLASS.paused}
                    >
                      {isPaidStatus(p.status) ? "Paid" : p.status.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <Dialog open={!!manage} onOpenChange={(v) => !v && setManage(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{manage?.name}</DialogTitle>
            <DialogDescription>
              {manage?.payment_kind === "payfast_form"
                ? CONTACT_WEBMASTER_MESSAGE
                : DOMAIN_MANAGE_MESSAGE}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setManage(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!change} onOpenChange={(v) => !v && setChange(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {deactivating && <TriangleAlert size={18} className="text-destructive" />}
              {change?.to === "paused" && "Pause billing?"}
              {change?.to === "cancelled" && "Cancel billing?"}
              {change?.to === "active" && "Resume billing?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {change?.account.name}
              {deactivating ? ` (${change?.account.provider})` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deactivating ? (
            <div className="grid gap-3 text-sm">
              <p role="alert" className="rounded-md bg-destructive/10 p-3 text-destructive">
                {DEACTIVATE_WARNING}
              </p>
              <label className="grid gap-1 text-xs font-semibold">
                Reason (optional)
                <Input
                  value={reason}
                  maxLength={300}
                  placeholder="Why is this being changed?"
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <label className="flex items-start gap-2 text-xs">
                <Checkbox
                  checked={ack}
                  onCheckedChange={(v) => setAck(v === true)}
                  className="mt-0.5"
                />
                <span>I have confirmed this with my developer or account manager.</span>
              </label>
            </div>
          ) : (
            <p className="text-sm">
              The developer will be emailed so the service can be switched back on.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as is</AlertDialogCancel>
            <Button
              variant={deactivating ? "destructive" : "default"}
              disabled={status.isPending || (!!deactivating && !ack)}
              onClick={() => change && status.mutate({ c: change, reason: reason.trim() })}
            >
              {change?.to === "paused" && "Pause billing"}
              {change?.to === "cancelled" && "Cancel billing"}
              {change?.to === "active" && "Resume billing"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!linkFor} onOpenChange={(v) => !v && setLinkFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Payment link</DialogTitle>
            <DialogDescription>
              {linkFor?.name}. Use a Payfast, PayPal or Cannaplug https link. Leave empty to remove
              it.
            </DialogDescription>
          </DialogHeader>
          <Input
            type="url"
            value={linkUrl}
            placeholder="https://"
            aria-label="Payment link"
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkFor(null)}>
              Cancel
            </Button>
            <Button
              disabled={link.isPending}
              onClick={() => linkFor && link.mutate({ slug: linkFor.slug, url: linkUrl.trim() })}
            >
              Save link
            </Button>
          </DialogFooter>
          {error && linkFor && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!paidFor} onOpenChange={(v) => !v && setPaidFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as paid</DialogTitle>
            <DialogDescription>
              {paidFor?.name}. Use this when the bill was paid outside this page (for example by
              card directly with the provider). It is added to the billing history with your name in
              the audit log, and the developer is emailed.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-sm">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Input
                inputMode="decimal"
                placeholder="Amount paid, e.g. 28.75"
                aria-label="Amount paid"
                value={paidForm.amount}
                onChange={(e) => setPaidForm((f) => ({ ...f, amount: e.target.value }))}
              />
              <select
                aria-label="Currency"
                className="rounded-md border border-input bg-background px-2 text-sm"
                value={paidForm.currency}
                onChange={(e) =>
                  setPaidForm((f) => ({ ...f, currency: e.target.value as "ZAR" | "USD" }))
                }
              >
                <option value="USD">USD</option>
                <option value="ZAR">ZAR</option>
              </select>
            </div>
            <Input
              type="date"
              aria-label="Date paid"
              max={paidMax}
              value={paidForm.date}
              onChange={(e) => setPaidForm((f) => ({ ...f, date: e.target.value }))}
            />
            <Input
              placeholder="How it was paid, e.g. card payment made directly with Shopify"
              aria-label="How it was paid"
              maxLength={200}
              value={paidForm.note}
              onChange={(e) => setPaidForm((f) => ({ ...f, note: e.target.value }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaidFor(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                manual.isPending ||
                !paidAmountOk ||
                !paidForm.date ||
                paidForm.note.trim().length < 3
              }
              onClick={() =>
                paidFor &&
                manual.mutate({
                  account: paidFor,
                  form: { ...paidForm, amount: paidForm.amount.replace(",", ".") },
                })
              }
            >
              Mark as paid
            </Button>
          </DialogFooter>
          {error && paidFor && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const SHORT: Record<string, [string, string]> = {
  "payfast-gateway": ["Payfast", "Online payments"],
  "shopify-admin-api": ["Shopify", "Admin and checkout API"],
  "godaddy-domain": ["GoDaddy", "Domain and DNS"],
  "vercel-hosting": ["Vercel", "Website infrastructure hosting provider"],
  "verifynow-id": ["VerifyNow", "ID verification"],
  "supabase-platform": ["Supabase", "Database and sign-in"],
  "email-push": ["Resend", "Email and push"],
  whatsapp: ["Meta", "WhatsApp messages"],
};

/** Billing in the redesigned admin: the numbers that matter, then one line per service. */
function BillingServices({
  data,
  today,
  isAdmin,
  view,
  onView,
  nextDue,
  lastPaid,
  nameOf,
  onManage,
  onPaid,
  onLink,
  onStatus,
}: {
  data: Data;
  today: string;
  isAdmin: boolean;
  view: "services" | "history";
  onView: (v: "services" | "history") => void;
  nextDue: (a: BillingAccount) => string | null;
  lastPaid: (id: string) => BillingPaymentRow | undefined;
  nameOf: (id: string) => string;
  onManage: (a: BillingAccount) => void;
  onPaid: (a: BillingAccount) => void;
  onLink: (a: BillingAccount) => void;
  onStatus: (a: BillingAccount, to: Change["to"]) => void;
}) {
  const short = (a: BillingAccount) => SHORT[a.slug] ?? [a.provider, a.name];
  const rows = data.accounts
    .map((a) => ({ a, next: nextDue(a), paid: lastPaid(a.id) }))
    .sort((x, y) => (x.next ?? "9999").localeCompare(y.next ?? "9999"));
  const due = rows.filter((r) => r.next);
  const first = due[0];
  const soon = due.filter((r) => daysUntil(r.next!, today) <= 30);
  const latest = data.payments.find((p) => isPaidStatus(p.status));
  const latestAccount = latest && data.accounts.find((a) => a.id === latest.account_id);
  const active = data.accounts.filter((a) => a.status === "active").length;
  const other = data.accounts.length - active;
  const pill = (r: (typeof rows)[number]): { tone: Tone; label: string } => {
    if (r.a.status === "paused") return { tone: "grey", label: "Paused" };
    if (r.a.status === "cancelled") return { tone: "red", label: "Cancelled" };
    if (r.a.status === "pending") return { tone: "grey", label: "Not started" };
    if (r.next && daysUntil(r.next, today) <= 7)
      return { tone: "amber", label: daysUntil(r.next, today) === 0 ? "Due today" : "Due soon" };
    return r.next && r.paid ? { tone: "green", label: "Paid" } : { tone: "green", label: "Active" };
  };
  const firstAmount = first && /^[^\d]*[\d\s,.]*\d/.exec(first.a.amount_text)?.[0];
  return (
    <>
      <StatStrip
        label="Billing at a glance"
        items={[
          {
            label: "Next bill",
            value: firstAmount || "None",
            hint: first ? `${short(first.a)[0]}, ${formatDay(first.next!)}` : "nothing scheduled",
            tone: first && daysUntil(first.next!, today) <= 7 ? "amber" : "grey",
          },
          {
            label: "Due in 30 days",
            value: soon.length,
            hint: soon.map((r) => short(r.a)[0]).join(" and ") || "nothing",
          },
          {
            label: "Last payment",
            value: latest ? formatMoney(latest.amount_cents, latest.currency) : "None",
            hint: latest
              ? `${latestAccount ? short(latestAccount)[0] : nameOf(latest.account_id)}, ${when(latest.created_at)}`
              : "none recorded",
            tone: latest ? "green" : "grey",
          },
          {
            label: "Services",
            value: data.accounts.length,
            hint: `${active} active${other ? `, ${other} not active` : ""}`,
          },
        ]}
      />
      <section className={`${CARD} overflow-hidden`}>
        <div className="border-b border-border p-3">
          <Segments
            label="Billing view"
            value={view}
            onChange={onView}
            items={[
              { id: "services", label: "Services" },
              { id: "history", label: "Payment history" },
            ]}
          />
        </div>
        {view === "services" ? (
          <ul className="divide-y divide-border" aria-label="Services">
            {rows.map((r) => {
              const { a, next, paid } = r;
              const p = pill(r);
              const [name, what] = short(a);
              const canChange = a.status !== "pending" && a.payment_kind !== "manage";
              const menu = (
                [
                  isAdmin && a.status === "active"
                    ? { label: "Mark as paid", icon: CircleCheck, run: () => onPaid(a) }
                    : null,
                  isAdmin && a.payment_kind !== "payfast_form" && a.payment_kind !== "manage"
                    ? { label: "Payment link", icon: Link2, run: () => onLink(a) }
                    : null,
                  canChange && a.status === "active"
                    ? { label: "Pause", icon: Pause, run: () => onStatus(a, "paused") }
                    : null,
                  canChange && (a.status === "paused" || a.status === "cancelled")
                    ? {
                        label: a.status === "paused" ? "Resume" : "Reactivate",
                        icon: Play,
                        run: () => onStatus(a, "active"),
                      }
                    : null,
                  canChange && a.status !== "cancelled"
                    ? { label: "Cancel", icon: XCircle, run: () => onStatus(a, "cancelled") }
                    : null,
                ] as const
              ).filter((x) => x !== null);
              const pays =
                a.payment_kind === "payfast_form" ||
                a.payment_kind === "manage" ||
                (a.payment_kind === "link" && !!a.payment_url);
              return (
                <li
                  key={a.id}
                  data-testid={`service-${a.slug}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_6.5rem_13rem]"
                >
                  <div className="col-span-2 flex min-w-0 items-center gap-3 @3xl:col-span-1">
                    <AccountLogo account={a} />
                    <div className="min-w-0">
                      <h2 className="font-semibold">{name}</h2>
                      <p className="text-xs text-muted-foreground">{what}</p>
                    </div>
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{a.amount_text || "Nothing to pay"}</p>
                    <p className="text-xs text-muted-foreground">{a.schedule_text}</p>
                  </div>
                  <div className="col-start-1 min-w-0 text-sm @3xl:col-start-auto">
                    {next ? (
                      <>
                        <p data-testid={`next-${a.slug}`} className="font-semibold">
                          {formatDay(next)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {dueLabel(daysUntil(next, today))}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">Nothing due</p>
                    )}
                    {paid && (
                      <p className="text-xs text-muted-foreground">
                        Paid {formatMoney(paid.amount_cents, paid.currency)} on{" "}
                        {when(paid.created_at)}
                      </p>
                    )}
                    {a.status_reason && a.status !== "active" && (
                      <p className="text-xs text-muted-foreground">Reason: {a.status_reason}</p>
                    )}
                  </div>
                  <div className="col-start-2 row-start-2 justify-self-end @3xl:col-start-auto @3xl:row-start-auto @3xl:justify-self-start">
                    <Pill tone={p.tone}>{p.label}</Pill>
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-2 @3xl:col-span-1">
                    {pays && (
                      <div className="flex-1 @3xl:flex-none [&>*]:w-full">
                        <PayControl
                          account={a}
                          paid={!!paid && !!next}
                          onManage={() => onManage(a)}
                        />
                      </div>
                    )}
                    {menu.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="rounded-xl border border-border"
                            aria-label={`More for ${name}`}
                          >
                            <MoreVertical size={16} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {menu.map((m) => (
                            <DropdownMenuItem key={m.label} onSelect={m.run}>
                              <m.icon size={14} /> {m.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : data.payments.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm" aria-label="Payment history">
            {data.payments.slice(0, 25).map((x) => (
              <li key={x.id} className="flex items-center gap-4 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{nameOf(x.account_id)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {when(x.created_at)},{" "}
                    {x.provider === "paypal"
                      ? "PayPal"
                      : x.provider === "manual"
                        ? "recorded by hand"
                        : "Payfast"}
                  </span>
                </span>
                <span className="font-semibold">{formatMoney(x.amount_cents, x.currency)}</span>
                <Pill tone={isPaidStatus(x.status) ? "green" : "grey"}>
                  {isPaidStatus(x.status) ? "Paid" : x.status.toLowerCase()}
                </Pill>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
