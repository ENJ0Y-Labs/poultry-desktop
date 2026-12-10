import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import DailyWorkPage from "./DailyWorkPage.jsx";
// eslint-disable-next-line no-unused-vars
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars
import { NavigationContext } from "../components/NavigationContext.jsx";

describe("DailyWorkPage feed workflow ownership", () => {
  it("does not expose a second feed usage entry point", () => {
    const contextValue = {
      error: "",
      batches: [{ id: "layer-batch", code: "L-001", type: "LAYER", status: "ACTIVE" }],
      dateRange: { from: "2026-11-01", to: "2026-11-30" },
      setDateRange: vi.fn(),
      farm: { timezone: "Africa/Lagos" },
      applicationSettings: { dateFormat: "YYYY-MM-DD" },
      dailyForm: { batchId: "layer-batch", date: "2026-11-07", notes: "", water: "" },
      setDailyForm: vi.fn(),
      emptyDaily: { batchId: "", date: "2026-11-07", notes: "", water: "" },
      emptyPopulationEvent: { batchId: "", date: "2026-11-07", quantity: "", reason: "", notes: "" },
      dailyRecord: { id: "daily-1", feed: [{ id: "usage-1", feedTypeName: "Layer Mash", quantityMilli: 2000, unit: "bag" }] },
      dailyRecordLoading: false,
      waterUnitLabel: "litres",
      mortalityForm: { batchId: "layer-batch", date: "2026-11-07", quantity: "", reason: "", notes: "" },
      setMortalityForm: vi.fn(),
      mortalityModalSignal: 0,
      cullingForm: { batchId: "layer-batch", date: "2026-11-07", quantity: "", reason: "", notes: "" },
      setCullingForm: vi.fn(),
      saving: false,
      saveDailyRecord: vi.fn(),
      recordPopulationEvent: vi.fn(),
      feedQuantity: value => String(Number(value) / 1000),
      dataLoadError: "",
      retryData: vi.fn(),
    };
    render(
      <NavigationContext.Provider value={{ activePage: "daily-work", activeTab: "daily-record" }}>
        <FarmManagerContext.Provider value={contextValue}>
          <DailyWorkPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );

    expect(screen.queryByRole("button", { name: "Record feed usage" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Feed usage" })).not.toBeInTheDocument();
    expect(screen.getByText("Layer Mash: 2 bag")).toBeInTheDocument();
    expect(document.querySelector(".daily-operations-analytics-full-width")).toHaveClass("full");
    expect(document.querySelector(".daily-operations-analytics-full-width .analytics-t-layout")).toBeInTheDocument();
    expect(screen.getByText(/Feed consumption is managed in Feed & Stock/)).toBeInTheDocument();
  });
});
