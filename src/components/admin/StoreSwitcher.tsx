import { Store } from "lucide-react";
import type { ScopeStore } from "@/lib/store-scope";

/** Shown only to staff who work at more than one store (admins always see every store). */
export function StoreSwitcher({
  stores,
  value,
  onChange,
}: {
  stores: ScopeStore[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  if (stores.length < 2) {
    return stores[0] ? (
      <span className="hidden items-center gap-1.5 text-xs font-semibold text-muted-foreground sm:flex">
        <Store size={14} /> {stores[0].name}
      </span>
    ) : null;
  }
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold">
      <Store size={14} className="text-primary" />
      <span className="sr-only">Store</span>
      <select
        aria-label="Store"
        className="h-9 rounded-md border border-input bg-background px-2 text-xs"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">All stores</option>
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.is_active ? "" : " (not open yet)"}
          </option>
        ))}
      </select>
    </label>
  );
}
