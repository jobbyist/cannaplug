// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const PID = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  setPrice: vi.fn(),
  list: vi.fn(),
  scope: vi.fn(),
}));
vi.mock("@/lib/admin.functions", () => ({
  saveAdminProductFn: mocks.save,
  attachProductImageFn: vi.fn(),
  createProductImageUploadFn: vi.fn(),
  removeProductImageFn: vi.fn(),
  listAdminProductsFn: vi.fn(),
}));
vi.mock("@/lib/stores.functions", () => ({
  listStorePricesFn: mocks.list,
  setStorePriceFn: mocks.setPrice,
}));
vi.mock("@/lib/store-scope", () => ({ useStoreScope: mocks.scope }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: vi.fn() } } }));

import { ProductEditDialog } from "@/components/admin/ProductEditDialog";

const product = {
  id: PID,
  slug: "sour-og",
  name: "Sour OG",
  category: "Flower",
  subcategory: null,
  description: null,
  price_rand: 100,
  regular_price_rand: null,
  sale_ends_at: null,
  sale_online_only: false,
  unit: "g",
  strain_type: null,
  badge: null,
  sort_order: 1,
  low_stock_threshold: 5,
  is_active: true,
  sku: null,
  barcode: null,
  cost_rand: null,
  brand: null,
  sell_online: true,
  sold_by_weight: false,
  requires_waiver: false,
  weight_step_g: 1,
  is_featured: false,
  image_url: null,
} as never;

const show = () =>
  render(
    <ProductEditDialog
      products={[product]}
      editingProduct={PID}
      setEditingProduct={() => {}}
      onSaved={async () => {}}
    />,
  );

describe("product editor with a second store selected", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("saves the Store 2 till price on its own and leaves the shared price untouched", async () => {
    mocks.scope.mockReturnValue({
      storeId: S2,
      stores: [
        { id: "m", name: "Cannaplug Main Store", is_default: true },
        { id: S2, name: "Cannaplug Store 2", is_default: false },
      ],
    });
    mocks.list.mockResolvedValue([{ id: PID, store_price: null }]);
    mocks.save.mockResolvedValue({});
    mocks.setPrice.mockResolvedValue({ ok: true });
    show();
    const field = await screen.findByLabelText(/till price at cannaplug store 2 only/i);
    await userEvent.type(field, "120");
    await userEvent.click(screen.getByRole("button", { name: /^save/i }));
    await waitFor(() => expect(mocks.setPrice).toHaveBeenCalled());
    expect(mocks.setPrice.mock.calls[0]![0].data).toMatchObject({
      productId: PID,
      storeId: S2,
      price: 120,
    });
    expect(mocks.save.mock.calls[0]![0].data.input.price_rand).toBe(100);
  });

  it("says the product was saved when only the store price fails", async () => {
    mocks.scope.mockReturnValue({
      storeId: S2,
      stores: [
        { id: "m", name: "Cannaplug Main Store", is_default: true },
        { id: S2, name: "Cannaplug Store 2", is_default: false },
      ],
    });
    mocks.list.mockResolvedValue([{ id: PID, store_price: null }]);
    mocks.save.mockResolvedValue({});
    mocks.setPrice.mockRejectedValue(new Error("network down"));
    show();
    await userEvent.type(
      await screen.findByLabelText(/till price at cannaplug store 2 only/i),
      "120",
    );
    await userEvent.click(screen.getByRole("button", { name: /^save/i }));
    expect(
      await screen.findByText(/the product was saved, but the cannaplug store 2 price was not/i),
    ).toBeTruthy();
  });

  it("shows no store price field when the main store (or all stores) is selected", async () => {
    mocks.scope.mockReturnValue({
      storeId: null,
      stores: [{ id: "m", name: "Main", is_default: true }],
    });
    show();
    await screen.findByLabelText(/^regular price/i);
    expect(screen.queryByTestId("store-price-field")).toBeNull();
  });
});
