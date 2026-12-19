import { useRef, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  commitStorePriceCsvFn,
  exportStorePricesCsvFn,
  previewStorePriceCsvFn,
} from "@/lib/product-csv.functions";
import { useStoreScope } from "@/lib/store-scope";

type Preview = Awaited<ReturnType<typeof previewStorePriceCsvFn>>;
type Result = Awaited<ReturnType<typeof commitStorePriceCsvFn>>;

const rand = (n: number | null) => (n === null ? "shop price" : `R${n.toFixed(2)}`);

/** Products → "Store prices (CSV)": sets one other store's till prices from a spreadsheet. Shared prices are never touched. */
export function StorePriceCsv({ onSaved }: { onSaved: () => Promise<void> }) {
  const { stores, storeId } = useStoreScope();
  const others = stores.filter((s) => !s.is_default);
  const [open, setOpen] = useState(false);
  const [pickedStore, setPickedStore] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<null | "export" | "read" | "save">(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  if (others.length === 0) return null;
  const store = others.find((s) => s.id === (pickedStore ?? storeId)) ?? others[0]!;

  const reset = () => {
    setCsv(null);
    setFileName("");
    setPreview(null);
    setResult(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const exportCurrent = async () => {
    setBusy("export");
    setError(null);
    try {
      const r = await exportStorePricesCsvFn({ data: { storeId: store.id } });
      const url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `cannaplug-${store.code}-prices.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not download the prices.");
    } finally {
      setBusy(null);
    }
  };

  const pick = async (file: File) => {
    reset();
    setBusy("read");
    try {
      const text = await file.text();
      setCsv(text);
      setFileName(file.name);
      setPreview(await previewStorePriceCsvFn({ data: { storeId: store.id, csv: text } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    if (!csv) return;
    setBusy("save");
    setError(null);
    try {
      setResult(
        await commitStorePriceCsvFn({
          data: { storeId: store.id, csv, key: crypto.randomUUID() },
        }),
      );
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nothing was saved.");
    } finally {
      setBusy(null);
    }
  };

  const shown = preview ? [...preview.sets, ...preview.clears].sort((a, b) => a.line - b.line) : [];
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <FileSpreadsheet size={14} /> Store prices (CSV)
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Prices for {store.name} (spreadsheet)</DialogTitle>
            <DialogDescription>
              Sets the till prices for {store.name} only. Shop prices and the main store are never
              changed by this upload. Only the sku and price columns are read.
            </DialogDescription>
          </DialogHeader>

          {others.length > 1 && !preview && !result && (
            <select
              aria-label="Store"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={store.id}
              onChange={(e) => setPickedStore(e.target.value)}
            >
              {others.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          {!preview && !result && (
            <div className="space-y-4 text-sm">
              <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                <li>Download this store's prices.</li>
                <li>Change the price column in Excel or Google Sheets and save as CSV.</li>
                <li>Upload it. You see every change before anything is saved.</li>
              </ol>
              <p className="text-xs text-muted-foreground">
                A price equal to the shop price removes the store's own price for that product.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                aria-label="Store price CSV"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void pick(f);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => void exportCurrent()}
                >
                  <Download size={14} />
                  {busy === "export" ? "Preparing…" : `Download ${store.name} prices`}
                </Button>
                <Button disabled={busy !== null} onClick={() => fileRef.current?.click()}>
                  {busy === "read" ? "Checking…" : "Upload edited CSV"}
                </Button>
              </div>
            </div>
          )}

          {preview && !result && (
            <div className="space-y-3 text-sm" data-testid="store-price-preview">
              <p className="text-xs text-muted-foreground">{fileName}</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <li>
                  <b>{preview.sets.length}</b> set
                </li>
                <li>
                  <b>{preview.clears.length}</b> back to shop price
                </li>
                <li>
                  <b>{preview.unchanged}</b> unchanged
                </li>
                <li className={preview.issues.length ? "text-destructive" : ""}>
                  <b>{preview.issues.length}</b> problem rows
                </li>
              </ul>
              {preview.issues.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-destructive">
                  {preview.issues.slice(0, 50).map((i, n) => (
                    <li key={n}>
                      Line {i.line}
                      {i.sku ? ` (${i.sku})` : ""}: {i.problem}
                    </li>
                  ))}
                </ul>
              )}
              {shown.length > 0 && (
                <ul className="max-h-64 space-y-1 overflow-y-auto text-xs">
                  {shown.map((c) => (
                    <li key={c.productId}>
                      {c.name}: {rand(c.from)} → {rand(c.to)}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <Button
                  disabled={busy !== null || preview.issues.length > 0 || shown.length === 0}
                  onClick={() => void confirm()}
                >
                  {busy === "save" ? "Saving…" : `Save ${shown.length} prices`}
                </Button>
                <Button variant="outline" onClick={reset}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-3 text-sm" data-testid="store-price-result">
              <p>
                Saved for {result.storeName}: <b>{result.set}</b> prices set,{" "}
                <b>{result.cleared}</b> back to the shop price, {result.unchanged} unchanged.
              </p>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
