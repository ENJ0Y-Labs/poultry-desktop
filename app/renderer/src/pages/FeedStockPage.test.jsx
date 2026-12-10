import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedApi } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  feedApi: {
    openingBalances: vi.fn().mockResolvedValue([]),
    purchases: vi.fn().mockResolvedValue([]),
    usageHistory: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0, hasMore: false }),
    createOpeningBalance: vi.fn().mockResolvedValue({}),
    updateConversion: vi.fn().mockResolvedValue({}),
    updateType: vi.fn().mockResolvedValue({}),
  },
}));
// eslint-disable-next-line no-unused-vars
import FeedStockPage from "./FeedStockPage.jsx";
// eslint-disable-next-line no-unused-vars
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars
import { NavigationContext } from "../components/NavigationContext.jsx";

const contextValue = {
  // FeedStockPage always renders the purchase form, including when another tab is active.
  // Supply the draft context used by the real App provider so these tests exercise the page, not an incomplete fixture.
  draftStatuses: {},
  discardDraft: vi.fn(),
  markDraftReviewed: vi.fn(),
  formatMoney: value => String(value),
  farm: { currency: "NGN" },
  batches: [],
  feedTypes: [],
  setFeedTypes: vi.fn(),
  feedInventory: [],
  feedUsageForm: { batchId: "", feedTypeId: "", usageDate: "2026-12-10", quantity: "", unit: "bag", reason: "" },
  setFeedUsageForm: vi.fn(),
  useFeed: vi.fn(),
  feedUsageModalSignal: 0,
  feedTypeForm: {
    name: "", brand: "", packagingName: "", packageWeightKg: "",
    unit: "bag", kgPerUnit: "", applicableTypes: ["LAYER", "BROILER", "TURKEY"],
  },
  setFeedTypeForm: vi.fn(),
  setError: vi.fn(),
  setSaving: vi.fn(),
  feedPurchaseForm: { feedTypeId: "", unit: "bag", purchaseDate: "", quantity: "", supplierId: "", totalCostMinor: "" },
  setFeedPurchaseForm: vi.fn(),
  inventoryItems: [],
  inventoryItemForm: { name: "", category: "SUPPLY", unit: "", reorderLevel: "" },
  setInventoryItemForm: vi.fn(),
  inventoryMovementForm: { itemId: "", date: "", movementType: "RECEIVE", quantity: "", reason: "", source: "", batchId: "" },
  setInventoryMovementForm: vi.fn(),
  inventoryMovements: [],
  suppliers: [],
  supplierForm: { name: "", phone: "", notes: "" },
  setSupplierForm: vi.fn(),
  saveSupplier: vi.fn(),
  archiveSupplier: vi.fn(),
  saving: false,
  saveInventoryItem: vi.fn(),
  loadInventoryMovements: vi.fn(),
  saveInventoryMovement: vi.fn(),
  createFeedType: vi.fn(),
  purchaseFeed: vi.fn(),
  // Feed API quantities are stored in thousandths; mirror App.jsx display formatting.
  feedQuantity: value => (Number(value || 0) / 1000).toString(),
};

describe("FeedStockPage", () => {
  beforeEach(() => vi.clearAllMocks());
  it("exposes opening stock entry without purchase or supplier fields", async () => {
    const context = {
      ...contextValue,
      feedTypes: [{ id: "feed-1", name: "Layer Mash", unit: "kg", status: "ACTIVE" }],
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "feed" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    expect(screen.getByRole("heading", { name: "Add opening stock" })).toBeInTheDocument();
    expect(screen.getByLabelText("Effective date")).toBeInTheDocument();
    expect(screen.getByLabelText("Reason / source")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record opening stock" })).toBeDisabled();
    expect(screen.getByText(/does not create a supplier, purchase, invoice, or feed expense/i)).toBeInTheDocument();
    await waitFor(() => expect(feedApi.openingBalances).toHaveBeenCalledWith("feed-1"));
  });

  it("submits opening stock with the feed type unit and refreshes its history", async () => {
    feedApi.openingBalances.mockResolvedValue([]);
    const context = {
      ...contextValue,
      feedTypes: [{ id: "feed-1", name: "Layer Mash", unit: "kg", status: "ACTIVE" }],
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "feed" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.change(screen.getAllByLabelText("Feed type")[0], { target: { value: "feed-1" } });
    fireEvent.change(screen.getByLabelText("Effective date"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getAllByLabelText("Quantity")[0], { target: { value: "25.5" } });
    fireEvent.change(screen.getByLabelText("Reason / source"), { target: { value: "Physical stock count" } });
    fireEvent.click(screen.getByRole("button", { name: "Record opening stock" }));

    await waitFor(() => expect(feedApi.createOpeningBalance).toHaveBeenCalledWith({
      feedTypeId: "feed-1",
      effectiveDate: "2026-11-01",
      quantity: 25.5,
      unit: "kg",
      reason: "Physical stock count",
    }));
    await waitFor(() => expect(feedApi.openingBalances).toHaveBeenCalledTimes(2));
  });

  it("edits brand and package identity without changing the feed type ID", async () => {
    const type = {
      id: "feed-a", name: "Grower Mash", brand: "Brand A", packagingName: "25 kg bag",
      packageWeightKg: 25, unit: "bag", status: "ACTIVE",
    };
    const updated = { ...type, brand: "Brand C", packagingName: "50 kg sack", packageWeightKg: null };
    feedApi.updateType.mockResolvedValue(updated);
    const context = { ...contextValue, feedTypes: [type] };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "feed" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit details" }));
    const form = screen.getByRole("form", { name: "Edit feed product" });
    fireEvent.change(within(form).getByLabelText("Brand"), { target: { value: "Brand C" } });
    fireEvent.change(within(form).getByLabelText("Package name"), { target: { value: "50 kg sack" } });
    fireEvent.change(within(form).getByLabelText("Package weight in kg (leave blank if unknown)"), { target: { value: "" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save product details" }));

    await waitFor(() => expect(feedApi.updateType).toHaveBeenCalledWith("feed-a", {
      name: "Grower Mash",
      brand: "Brand C",
      packagingName: "50 kg sack",
      packageWeightKg: null,
    }));
    expect(context.setFeedTypes).toHaveBeenCalledWith(expect.any(Function));
  });

  it("shows brands when selecting feed for a purchase", () => {
    const context = {
      ...contextValue,
      feedTypes: [
        { id: "feed-a", name: "Grower Mash", brand: "Brand A", unit: "bag", status: "ACTIVE" },
        { id: "feed-b", name: "Grower Mash", brand: "Brand B", unit: "bag", status: "ACTIVE" },
      ],
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "purchases" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Record purchase" }));
    const select = screen.getByLabelText("Feed type");
    expect(within(select).getByRole("option", { name: "Grower Mash · Brand A (bag)" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "Grower Mash · Brand B (bag)" })).toBeInTheDocument();
  });

  it("renders package metadata fields without literal escaped newline text", () => {
    const { container } = render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "feed" }}>
        <FarmManagerContext.Provider value={contextValue}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    expect(screen.getByLabelText("Package name")).toBeInTheDocument();
    expect(screen.getByLabelText("Package weight in kg (leave blank if unknown)")).toBeInTheDocument();
    expect(screen.getByLabelText("Unit e.g. bag or kg")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Layers" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Broilers" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Turkeys" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Turkeys" }));
    expect(contextValue.setFeedTypeForm).toHaveBeenCalledWith(expect.objectContaining({
      applicableTypes: ["LAYER", "BROILER"],
    }));
    expect(container.textContent).not.toContain("\\n");
  });

  it("loads and displays purchase history with supplier and product details", async () => {
    feedApi.purchases.mockResolvedValue([{
      id: "purchase-1",
      feedTypeId: "feed-1",
      feedTypeName: "Layer Mash",
      brand: "Happy Chicken",
      supplierName: "Farm Supplies Ltd",
      purchaseDate: "2026-12-01",
      quantityMilli: 25000,
      unit: "bag",
      totalCostMinor: 12500000,
      createdAt: "2026-12-01T09:00:00Z",
    }]);
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "purchases" }}>
        <FarmManagerContext.Provider value={contextValue}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    await waitFor(() => expect(feedApi.purchases).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("table", { name: "Feed purchase history" })).toBeInTheDocument();
    expect(screen.getByText("Layer Mash · Happy Chicken")).toBeInTheDocument();
    expect(screen.getByText("Farm Supplies Ltd")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01")).toBeInTheDocument();
    expect(screen.getByText("25 bag")).toBeInTheDocument();
  });

  it("opens inventory item details without leaving the inventory list", () => {
    const context = {
      ...contextValue,
      inventoryItems: [{ id: "item-1", name: "Vitamin supplement", category: "DRUG", quantityOnHand: 12, reorderLevel: 3, unit: "bottle", status: "ACTIVE" }],
    };
    const initialHash = window.location.hash;
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "inventory" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("dialog", { name: "Vitamin supplement" })).toBeInTheDocument();
    expect(within(screen.getByRole("dialog", { name: "Vitamin supplement" })).getByText("3 bottle")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog", { name: "Vitamin supplement" })).getByRole("button", { name: "Edit inventory item" })).toBeInTheDocument();
    expect(context.loadInventoryMovements).toHaveBeenCalledWith("item-1");
    expect(screen.getByRole("table", { name: "Inventory items" })).toBeInTheDocument();
    expect(window.location.hash).toBe(initialHash);
    fireEvent.click(screen.getByRole("button", { name: "Close drawer" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens supplier contact details in the contextual drawer", () => {
    const context = {
      ...contextValue,
      batches: [{ id: "batch-1", code: "B-2026-001", supplierId: "supplier-1", type: "BROILER", placementDate: "2026-10-10", status: "ACTIVE" }],
      suppliers: [{ id: "supplier-1", name: "Farm Inputs Ltd", phone: "08012345678", email: "sales@example.test", address: "Port Harcourt", notes: "Feed supplier", status: "ACTIVE" }],
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "suppliers" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const drawer = screen.getByRole("dialog", { name: "Farm Inputs Ltd" });
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByText("sales@example.test")).toBeInTheDocument();
    expect(within(drawer).getByText("Feed supplier")).toBeInTheDocument();
    expect(within(drawer).getByText("B-2026-001")).toBeInTheDocument();
    expect(within(drawer).getByRole("button", { name: "Edit supplier" })).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Suppliers" })).queryByText("Feed supplier")).not.toBeInTheDocument();
  });

  it("completes a feed purchase through the review step", () => {
    const context = {
      ...contextValue,
      feedTypes: [{ id: "feed-1", name: "Layer Mash", unit: "kg", status: "ACTIVE" }],
      feedPurchaseForm: {
        feedTypeId: "feed-1", unit: "kg", purchaseDate: "2026-11-01",
        quantity: "25.5", supplierId: "", totalCostMinor: "25000",
      },
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "purchases" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Record purchase" }));
    const dialog = screen.getByRole("dialog", { name: "Feed purchase" });
    expect(within(dialog).getByText("STEP 1 OF 4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(within(dialog).getByText("STEP 2 OF 4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(within(dialog).getByText("STEP 3 OF 4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(within(dialog).getByText("STEP 4 OF 4")).toBeInTheDocument();
    expect(within(dialog).getByText("25.5 kg")).toBeInTheDocument();
    expect(within(dialog).getByText("₦25000")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Record purchase" }));
    expect(context.purchaseFeed).toHaveBeenCalledTimes(1);
  });


  it("shows recent feed usage with the batch, product, quantity and recorded time", async () => {
    feedApi.usageHistory.mockResolvedValue({
      items: [{
        id: "usage-1", batchId: "batch-1", batchCode: "L-2026-001",
        feedTypeId: "feed-1", feedTypeName: "Layer Mash", brand: "Hybrid",
        usageDate: "2026-12-09", quantityMilli: 12500, unit: "bag",
        reason: "Morning feeding", createdAt: "2026-12-09T08:30:00Z",
      }],
      total: 1, limit: 20, offset: 0, hasMore: false,
    });
    const context = {
      ...contextValue,
      batches: [{ id: "batch-1", code: "L-2026-001", type: "LAYER", status: "ACTIVE" }],
      feedTypes: [{ id: "feed-1", name: "Layer Mash", brand: "Hybrid", unit: "bag", status: "ACTIVE", applicableTypes: ["LAYER"] }],
    };
    render(
      <NavigationContext.Provider value={{ activePage: "feed-stock", activeTab: "feed" }}>
        <FarmManagerContext.Provider value={context}>
          <FeedStockPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    const usageTable = await screen.findByRole("table", { name: "Recent feed usage" });
    expect(usageTable).toBeInTheDocument();
    expect(within(usageTable).getByText("L-2026-001")).toBeInTheDocument();
    expect(within(usageTable).getByText("Layer Mash · Hybrid")).toBeInTheDocument();
    expect(screen.getByText("12.5 bag")).toBeInTheDocument();
    expect(feedApi.usageHistory).toHaveBeenCalledWith({
      batchId: "", feedTypeId: "", from: "", to: "", limit: 20, offset: 0,
    });
    fireEvent.click(screen.getByRole("button", { name: "Record feed usage" }));
    expect(screen.getByRole("dialog", { name: "Record feed usage" })).toBeInTheDocument();
  });


});