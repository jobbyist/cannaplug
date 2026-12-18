import { useEffect, useRef, useState } from "react";
import { PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addLoyaltyPointsFn, recentManualGrantsFn } from "@/lib/loyalty-desk.functions";
import type { ManualGrant } from "@/lib/loyalty-desk.server";
import { MAX_MANUAL_POINTS, newKey, parsePoints } from "./loyalty-logic";

/**
 * Managers and admins add loyalty points by hand, with a reason (shown here and kept in the audit log). No till is
 * needed. The member sees "Points added by the CannaPlug team" in their points history.
 */
export function AddPointsCard({
  customer,
  onAdded,
}: {
  customer: { id: string; name: string };
  onAdded: (text: string) => Promise<void> | void;
}) {
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<ManualGrant[]>([]);
  // One key per intended addition: a retry after a network error reuses it, so points are never added twice.
  const key = useRef<string | null>(null);

  const loadRecent = async () => {
    try {
      setRecent(await recentManualGrantsFn({ data: { customerId: customer.id } }));
    } catch {
      setRecent([]);
    }
  };
  useEffect(() => {
    setPoints("");
    setReason("");
    setError(null);
    key.current = null;
    void loadRecent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.id]);

  const n = parsePoints(points);
  const okReason = reason.trim().length >= 3;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!n || !okReason || busy) return;
    setBusy(true);
    setError(null);
    key.current ??= newKey("add-points");
    try {
      const res = await addLoyaltyPointsFn({
        data: { customerId: customer.id, points: n, reason: reason.trim(), key: key.current },
      });
      key.current = null;
      setPoints("");
      setReason("");
      await onAdded(
        `${res.points} point${res.points === 1 ? "" : "s"} added for ${customer.name}. New balance: ${res.balance}.`,
      );
      await loadRecent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work and no points were added.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="grid content-start gap-3 rounded-xl border border-border bg-card p-4"
      aria-label="Add points"
    >
      <header>
        <h3 className="flex items-center gap-2 font-semibold text-forest">
          <PlusCircle size={16} aria-hidden /> Add points
        </h3>
        <p className="text-xs text-muted-foreground">
          Managers and admins only. Use for goodwill, corrections or points missed on a sale.
        </p>
      </header>
      <form className="grid gap-3" onSubmit={(e) => void submit(e)}>
        <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <div className="grid gap-1">
            <Label htmlFor="add-points-n">Points</Label>
            <Input
              id="add-points-n"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 4"
              value={points}
              onChange={(e) => setPoints(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="add-points-reason">Reason</Label>
            <Input
              id="add-points-reason"
              maxLength={200}
              placeholder="e.g. Points missed on a till sale"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        {points !== "" && !n && (
          <p className="text-xs text-destructive">
            Enter whole points from 1 to {MAX_MANUAL_POINTS}.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={busy || !n || !okReason}>
          {n ? `Add ${n} point${n === 1 ? "" : "s"}` : "Add points"}
        </Button>
      </form>
      {recent.length > 0 && (
        <ul className="grid gap-1 text-xs text-muted-foreground" aria-label="Points added by hand">
          {recent.map((g, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                +{g.points} · {g.reason}
              </span>
              <span className="shrink-0">
                {g.by} · {new Date(g.at).toLocaleDateString("en-ZA")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
