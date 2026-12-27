import { Initials, PanelHead, Pill, Segments } from "@/components/admin/shell/kit";
import { CARD, shortWhen, useBringIntoView, useNewLook } from "@/components/admin/shell/look";
import { useCallback, useEffect, useState } from "react";
import { Eye, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIdempotencyKey } from "@/hooks/useIdempotencyKey";
import {
  listVerificationsFn,
  reviewVerificationFn,
  viewVerificationDocumentFn,
} from "@/lib/verification.functions";
import { IdCreditsCard } from "./IdCreditsCard";
import { resetVerificationAttemptsFn } from "@/lib/launch-rules.functions";
import type { VerificationQueueItem } from "@/lib/verification-data.server";
import {
  REJECTION_REASONS,
  documentTypeLabel,
  isExpired,
  type RejectionCode,
} from "@/lib/verification-logic";

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" }) : "—";

const ageOf = (dob: string | null) => {
  if (!dob) return null;
  const born = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  if (
    now.getMonth() < born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())
  )
    age -= 1;
  return age;
};

type Scope = "pending" | "decided";

/** Admin only: unlock a member who used all 5 ID attempts. The reason is kept in the audit log. */
function ResetAttempts({
  item,
  onDone,
}: {
  item: VerificationQueueItem;
  onDone: (msg: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await resetVerificationAttemptsFn({
        data: { memberId: item.user_id, reason, key: crypto.randomUUID() },
      });
      setOpen(false);
      onDone(`${item.full_name ?? "The member"} can upload their ID again.`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Reset attempts
      </Button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Reset ID attempts</DialogTitle>
              <DialogDescription>
                {item.full_name ?? "This member"} used all 5 attempts. Resetting lets them upload
                their ID again. Say why (at least 10 characters). Do not include personal details.
              </DialogDescription>
            </DialogHeader>
            <Label htmlFor="reset-reason">Reason</Label>
            <Textarea
              id="reset-reason"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
            {err && (
              <p role="alert" className="text-xs text-destructive">
                {err}
              </p>
            )}
            <Button disabled={busy || reason.trim().length < 10} onClick={() => void submit()}>
              {busy ? "Resetting…" : "Reset attempts"}
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export function IdChecksPanel({ canResetAttempts = false }: { canResetAttempts?: boolean } = {}) {
  const [scope, setScope] = useState<Scope>("pending");
  const [items, setItems] = useState<VerificationQueueItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<VerificationQueueItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isNew = useNewLook();

  const load = useCallback(async (which: Scope) => {
    try {
      setError(null);
      setItems(await listVerificationsFn({ data: { scope: which } }));
    } catch (err) {
      setItems([]);
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    setItems(null);
    void load(scope);
  }, [scope, load]);

  return (
    <div>
      <PanelHead
        line={
          scope !== "pending" || items === null
            ? "Every new member's ID is checked before their first order"
            : items.length
              ? `${items.length} waiting for a decision`
              : "Nobody is waiting"
        }
      />
      <div className={isNew ? "hidden" : "mb-4 flex flex-wrap items-center justify-between gap-3"}>
        <h1 className="font-display text-xl font-extrabold uppercase">ID checks</h1>
        <div className="flex gap-2" role="tablist" aria-label="ID check list">
          {(["pending", "decided"] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              role="tab"
              aria-selected={scope === s}
              variant={scope === s ? "default" : "outline"}
              onClick={() => setScope(s)}
            >
              {s === "pending" ? "Waiting for review" : "Recently decided"}
            </Button>
          ))}
        </div>
      </div>
      <IdCreditsCard canSetReserve={canResetAttempts} />
      {notice && (
        <p role="status" className="mb-3 rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {isNew && (
        <div className="grid items-start gap-4 @4xl:grid-cols-[19rem_minmax(0,1fr)]">
          <section className={`${CARD} min-w-0 overflow-hidden`} aria-label="ID check list">
            <div className="p-3">
              <Segments
                label="ID check list"
                value={scope}
                onChange={(next) => {
                  setSelected(null);
                  setScope(next);
                }}
                items={[
                  {
                    id: "pending",
                    label: "Waiting",
                    ...(scope === "pending" && items ? { count: items.length } : {}),
                  },
                  { id: "decided", label: "Decided" },
                ]}
              />
            </div>
            {items === null ? (
              <p className="border-t border-border p-6 text-sm text-muted-foreground">Loading…</p>
            ) : items.length === 0 ? (
              <p className="border-t border-border p-8 text-center text-sm text-muted-foreground">
                {scope === "pending" ? "No IDs are waiting for review." : "Nothing decided yet."}
              </p>
            ) : (
              <ul className="divide-y divide-border border-t border-border">
                {items.map((item) => {
                  const on = selected?.user_id === item.user_id;
                  return (
                    <li key={item.user_id} className={on ? "bg-[#F3FAF5] dark:bg-primary/20" : ""}>
                      <button
                        type="button"
                        aria-expanded={on}
                        onClick={() => setSelected(on ? null : item)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left"
                      >
                        <Initials name={item.full_name} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">
                            {item.full_name ?? "Unnamed"}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {documentTypeLabel(item.document_type)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {(() => {
                              const at = scope === "pending" ? item.submitted_at : item.reviewed_at;
                              return at ? shortWhen(at) : "";
                            })()}
                          </span>
                        </span>
                        {item.status !== "pending" && (
                          <Pill tone={item.status === "rejected" ? "red" : "green"}>
                            {item.status === "rejected" ? "Rejected" : "Approved"}
                          </Pill>
                        )}
                      </button>
                      {canResetAttempts &&
                        item.status === "rejected" &&
                        (item.attempt_count ?? 0) >= 5 && (
                          <div className="px-4 pb-3">
                            <ResetAttempts
                              item={item}
                              onDone={(msg) => {
                                setNotice(msg);
                                void load(scope);
                              }}
                            />
                          </div>
                        )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {selected ? (
            <ReviewDialog
              key={selected.user_id}
              inline
              item={selected}
              onClose={() => setSelected(null)}
              onDecided={async (message) => {
                setSelected(null);
                setNotice(message);
                await load(scope);
              }}
            />
          ) : (
            <p className="hidden rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground @4xl:block">
              Choose a member to see their ID.
            </p>
          )}
        </div>
      )}
      {!isNew && items === null && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!isNew && items && items.length === 0 && !error && (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {scope === "pending" ? "No IDs are waiting for review." : "Nothing decided yet."}
        </p>
      )}
      {!isNew && items && items.length > 0 && (
        <Table data-testid="id-checks-table">
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Document</TableHead>
              <TableHead>Declared DOB</TableHead>
              <TableHead>{scope === "pending" ? "Submitted" : "Decided"}</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.user_id}>
                <TableCell>
                  <p className="font-medium">{item.full_name ?? "Unnamed"}</p>
                  <p className="text-xs text-muted-foreground">{item.email ?? "—"}</p>
                </TableCell>
                <TableCell>
                  {documentTypeLabel(item.document_type)}
                  <p className="text-xs text-muted-foreground">
                    {item.document_expires_on
                      ? `Expires ${item.document_expires_on}`
                      : "Does not expire"}
                  </p>
                </TableCell>
                <TableCell>
                  {item.declared_dob ?? "—"}
                  {ageOf(item.declared_dob) !== null && (
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      ({ageOf(item.declared_dob)})
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {when(scope === "pending" ? item.submitted_at : item.reviewed_at)}
                </TableCell>
                <TableCell>
                  <Badge>{item.status}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  {canResetAttempts &&
                    item.status === "rejected" &&
                    (item.attempt_count ?? 0) >= 5 && (
                      <span className="mr-2 inline-block">
                        <ResetAttempts
                          item={item}
                          onDone={(msg) => {
                            setNotice(msg);
                            void load(scope);
                          }}
                        />
                      </span>
                    )}
                  <Button size="sm" variant="outline" onClick={() => setSelected(item)}>
                    {item.status === "pending" ? "Review" : "Details"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {!isNew && selected && (
        <ReviewDialog
          item={selected}
          onClose={() => setSelected(null)}
          onDecided={async (message) => {
            setSelected(null);
            setNotice(message);
            await load(scope);
          }}
        />
      )}
    </div>
  );
}

function ReviewDialog({
  item,
  onClose,
  onDecided,
  inline = false,
}: {
  /** Beside the list (new look) instead of in a pop-up. */
  inline?: boolean;
  item: VerificationQueueItem;
  onClose: () => void;
  onDecided: (message: string) => Promise<void>;
}) {
  const ref = useBringIntoView<HTMLElement>(inline ? item.user_id : null);
  const pending = item.status === "pending";
  const [doc, setDoc] = useState<{ url: string; isPdf: boolean } | null>(null);
  const [opening, setOpening] = useState(false);
  const [checked, setChecked] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [code, setCode] = useState<RejectionCode | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useIdempotencyKey();

  const open = async () => {
    setOpening(true);
    setError(null);
    try {
      const result = await viewVerificationDocumentFn({ data: { userId: item.user_id } });
      setDoc({ url: result.url, isPdf: result.isPdf });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setOpening(false);
    }
  };

  const decide = async (decision: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    try {
      await reviewVerificationFn({
        data: {
          userId: item.user_id,
          decision,
          rejectionCode: decision === "reject" && code ? code : null,
          note: note.trim() === "" ? null : note.trim(),
          key: key.get(),
        },
      });
      key.reset();
      await onDecided(
        decision === "approve"
          ? `${item.full_name ?? "Member"} is verified and can now order.`
          : `${item.full_name ?? "Member"}'s ID was rejected; they've been told why.`,
      );
    } catch (err) {
      setError(errorText(err));
      key.reset();
    } finally {
      setBusy(false);
    }
  };

  const title = `${item.full_name ?? "Member"} — ID review`;
  const about = (
    <>
      {documentTypeLabel(item.document_type)}
      {item.document_expires_on ? ` · expires ${item.document_expires_on}` : " · does not expire"}
      {" · declared date of birth "}
      {item.declared_dob ?? "—"}
      {ageOf(item.declared_dob) !== null && ` (age ${ageOf(item.declared_dob)})`} · submission{" "}
      {item.attempt_count}
    </>
  );
  const content = (
    <>
      <div className="rounded-lg border border-border p-3">
        {doc ? (
          doc.isPdf ? (
            <a
              href={doc.url}
              target="_blank"
              rel="noreferrer noopener"
              className="text-sm font-semibold text-primary underline"
            >
              Open the PDF in a new tab
            </a>
          ) : (
            <img
              src={doc.url}
              alt={`ID document for ${item.full_name ?? "member"}`}
              className="max-h-80 w-full rounded object-contain"
            />
          )
        ) : (
          <Button size="sm" variant="outline" disabled={opening} onClick={() => void open()}>
            <Eye size={14} className="mr-1.5" />
            {opening ? "Opening…" : "View ID document"}
          </Button>
        )}
        <p className="mt-2 text-[0.7rem] text-muted-foreground">
          Opening an ID is logged against your name. The link expires after 60 seconds.
        </p>
      </div>

      {isExpired(item.document_expires_on) && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          This document expired on {item.document_expires_on}. It cannot be approved.
        </p>
      )}

      {!pending && (
        <p className="text-xs text-muted-foreground">
          Decided {when(item.reviewed_at)}
          {item.rejection_code &&
            ` — rejected: ${REJECTION_REASONS.find((r) => r.code === item.rejection_code)?.label ?? item.rejection_code}`}
          {item.rejection_note && ` (${item.rejection_note})`}
        </p>
      )}

      {pending && !rejecting && (
        <label className="flex items-start gap-2 text-xs">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>
            I have checked that the photo is the member, the name matches their account, the
            document is current (SA IDs do not expire; passports and licences must be in date), and
            the date of birth matches and is 18+.
          </span>
        </label>
      )}

      {pending && rejecting && (
        <div className="grid gap-2">
          <Label htmlFor="reject-reason">Reason (shown to the member)</Label>
          <select
            id="reject-reason"
            value={code}
            onChange={(e) => setCode(e.target.value as RejectionCode | "")}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Choose a reason…</option>
            {REJECTION_REASONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
          <Label htmlFor="reject-note">Note {code === "other" ? "(required)" : "(optional)"}</Label>
          <Textarea
            id="reject-note"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Visible to the member — don't include anything private."
          />
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        {pending && !rejecting && (
          <>
            <Button variant="outline" onClick={() => setRejecting(true)}>
              Reject…
            </Button>
            <Button
              disabled={!checked || busy || isExpired(item.document_expires_on)}
              onClick={() => void decide("approve")}
            >
              <ShieldCheck size={14} className="mr-1.5" />
              {busy ? "Approving…" : "Approve"}
            </Button>
          </>
        )}
        {pending && rejecting && (
          <>
            <Button variant="outline" onClick={() => setRejecting(false)}>
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={!code || (code === "other" && note.trim() === "") || busy}
              onClick={() => void decide("reject")}
            >
              {busy ? "Rejecting…" : "Confirm rejection"}
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
  if (inline)
    return (
      <section
        ref={ref}
        aria-label={title}
        className={`${CARD} order-first grid scroll-mt-4 min-w-0 gap-4 p-5 @4xl:order-none`}
      >
        <div>
          <h2 className="font-semibold">{item.full_name ?? "Member"}</h2>
          <p className="text-xs text-muted-foreground">{about}</p>
        </div>
        {content}
      </section>
    );
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{about}</DialogDescription>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );
}
