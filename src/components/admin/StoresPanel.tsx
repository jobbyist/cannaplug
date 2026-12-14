import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listAllStoresFn,
  listStaffStoresFn,
  saveStoreFn,
  setStaffStoresFn,
} from "@/lib/stores.functions";

type StoreRow = Awaited<ReturnType<typeof listAllStoresFn>>[number];

/** Admin only: store details, opening a store to customers, and which stores each staff member works at. */
export function StoresPanel() {
  const qc = useQueryClient();
  const stores = useQuery({ queryKey: ["admin", "stores"], queryFn: () => listAllStoresFn() });
  const staff = useQuery({
    queryKey: ["admin", "staff-stores"],
    queryFn: () => listStaffStoresFn(),
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<(Partial<StoreRow> & { isNew?: boolean }) | null>(null);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setErr(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await qc.invalidateQueries({ queryKey: ["admin", "stores"] });
      await qc.invalidateQueries({ queryKey: ["admin", "staff-stores"] });
      window.dispatchEvent(new Event("cannaplug-store-scope"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    }
  };

  const save = () =>
    draft &&
    run(
      () =>
        saveStoreFn({
          data: {
            id: draft.isNew ? null : (draft.id ?? null),
            code: draft.code ?? "",
            name: draft.name ?? "",
            address: draft.address ?? null,
            phone: draft.phone ?? null,
            hours: draft.hours ?? null,
            isActive: draft.is_active ?? false,
            key: crypto.randomUUID(),
          },
        }).then(() => setDraft(null)),
      "Store saved.",
    );

  const toggleStaff = (userId: string, current: string[], storeId: string) => {
    const next = current.includes(storeId)
      ? current.filter((x) => x !== storeId)
      : [...current, storeId];
    if (next.length === 0) return setErr("A staff member must work at at least one store.");
    void run(
      () =>
        setStaffStoresFn({
          data: { targetUserId: userId, storeIds: next, key: crypto.randomUUID() },
        }),
      "Staff stores updated.",
    );
  };

  return (
    <div className="space-y-8">
      <h1 className="font-display text-xl font-extrabold uppercase">Stores</h1>
      {msg && (
        <p role="status" className="text-xs text-primary">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="text-xs text-destructive">
          {err}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Stores</h2>
          <Button size="sm" onClick={() => setDraft({ isNew: true, is_active: false })}>
            Add a store
          </Button>
        </div>
        {(stores.data ?? []).map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
          >
            <div>
              <p className="font-semibold">
                {s.name} <span className="text-xs text-muted-foreground">({s.code})</span>
                {s.is_default && <span className="ml-2 text-xs text-primary">Main store</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {s.address || "No address yet"} · {s.hours || "No hours yet"} ·{" "}
                {s.is_active ? "Open to customers" : "Not open to customers yet"}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setDraft({ ...s })}>
              Edit
            </Button>
          </div>
        ))}
        {draft && (
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
            <Input
              aria-label="Store name"
              placeholder="Store name"
              value={draft.name ?? ""}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <Input
              aria-label="Store code"
              placeholder="Short code, e.g. store-2"
              value={draft.code ?? ""}
              onChange={(e) => setDraft({ ...draft, code: e.target.value })}
            />
            <Input
              aria-label="Address"
              placeholder="Address"
              value={draft.address ?? ""}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
            />
            <Input
              aria-label="Phone"
              placeholder="Phone"
              value={draft.phone ?? ""}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            />
            <Input
              aria-label="Opening hours"
              placeholder="Opening hours"
              value={draft.hours ?? ""}
              onChange={(e) => setDraft({ ...draft, hours: e.target.value })}
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={draft.is_active ?? false}
                onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
              />
              Open to customers (shows on signup and checkout)
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <Button size="sm" onClick={() => void save()}>
                Save store
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDraft(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold">Who works where</h2>
        <p className="text-xs text-muted-foreground">
          Admins see every store. Managers and budtenders see only the stores ticked here. New staff
          accounts are created on the Staff tab, then ticked for their store here.
        </p>
        {(staff.data ?? []).map((m) => (
          <div key={m.user_id} className="rounded-lg border p-3 text-sm">
            <p className="font-semibold">
              {m.full_name || m.email}{" "}
              <span className="text-xs text-muted-foreground">{m.role}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              {(stores.data ?? []).map((s) => (
                <label key={s.id} className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    disabled={m.role === "admin"}
                    checked={m.store_ids.includes(s.id)}
                    onChange={() => toggleStaff(m.user_id, m.store_ids, s.id)}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
