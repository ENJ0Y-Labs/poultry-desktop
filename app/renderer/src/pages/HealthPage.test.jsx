import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import HealthPage from "./HealthPage.jsx";
// eslint-disable-next-line no-unused-vars
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars
import { NavigationContext } from "../components/NavigationContext.jsx";

const batches = [
  { id: "batch-1", code: "B-2026-001", status: "ACTIVE" },
  { id: "batch-2", code: "B-2026-002", status: "ACTIVE" },
];

function createContext(overrides = {}) {
  return {
    error: "",
    formatMoney: value => String(value ?? 0),
    farm: { currency: "NGN" },
    batches,
    selectedBatchId: "batch-1",
    healthBatchId: "batch-1",
    setHealthBatchId: vi.fn(),
    healthRecordsLoading: false,
    healthForm: { batchId: "batch-1", date: "2026-12-02", conditionProblem: "", description: "", action: "" },
    setHealthForm: vi.fn(),
    drugForm: { batchId: "batch-1", date: "2026-12-02", drug: "", quantity: "", costMinor: "", reason: "" },
    setDrugForm: vi.fn(),
    vaccinationForm: { batchId: "batch-1", date: "2026-12-02", vaccine: "", dose: "", quantity: "", notes: "" },
    setVaccinationForm: vi.fn(),
    emptyHealth: { batchId: "", date: "", conditionProblem: "", description: "", action: "" },
    emptyDrug: { batchId: "", date: "", drug: "", quantity: "", costMinor: "", reason: "" },
    emptyVaccination: { batchId: "", date: "", vaccine: "", dose: "", quantity: "", notes: "" },
    healthRecords: [],
    drugRecords: [],
    vaccinationRecords: [],
    saving: false,
    saveHealth: vi.fn(),
    saveDrug: vi.fn(),
    saveVaccination: vi.fn(),
    loadHealthForBatch: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function renderHealth(context = createContext(), activeTab = "drugs") {
  return render(
    <NavigationContext.Provider value={{ activePage: "health", activeTab }}>
      <FarmManagerContext.Provider value={context}>
        <HealthPage />
      </FarmManagerContext.Provider>
    </NavigationContext.Provider>
  );
}

function renderHealthWithState(context) {
  // eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
  function Harness() {
    const [healthBatchId, setHealthBatchId] = useState(context.healthBatchId);
    return (
      <NavigationContext.Provider value={{ activePage: "health", activeTab: "drugs" }}>
        <FarmManagerContext.Provider value={{ ...context, healthBatchId, setHealthBatchId }}>
          <HealthPage />
        </FarmManagerContext.Provider>
      </NavigationContext.Provider>
    );
  }
  return render(<Harness />);
}

describe("HealthPage batch context", () => {
  it("loads the selected batch when Health opens and when the shared batch changes", async () => {
    const context = createContext();
    renderHealthWithState(context);

    await waitFor(() => expect(context.loadHealthForBatch).toHaveBeenCalledWith("batch-1"));

    fireEvent.change(screen.getByRole("combobox", { name: "Health history batch" }), {
      target: { value: "batch-2" },
    });

    await waitFor(() => expect(context.loadHealthForBatch).toHaveBeenCalledWith("batch-2"));
  });

  it("chooses the preferred batch and loads all histories when no Health batch is selected", async () => {
    const context = createContext({ healthBatchId: "", selectedBatchId: "batch-2" });
    renderHealthWithState(context);

    await waitFor(() => expect(context.loadHealthForBatch).toHaveBeenCalledWith("batch-2"));
  });

  it.each(["health-record", "drugs", "vaccination"])("shows a loading state for the %s history while its shared request is pending", tab => {
    renderHealth(createContext({ healthRecordsLoading: true, healthRecordsError: "" }), tab);
    expect(screen.getByRole("status")).toHaveTextContent("Loading records");
    expect(screen.queryByText("Nothing here yet")).not.toBeInTheDocument();
  });

  it("retries a failed shared history request instead of showing a successful empty table", () => {
    const loadHealthForBatch = vi.fn();
    renderHealth(createContext({
      healthRecordsLoading: false,
      healthRecordsError: "Health history could not be loaded.",
      loadHealthForBatch,
    }));

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(loadHealthForBatch).toHaveBeenCalledWith("batch-1");
    expect(screen.getByRole("alert")).toHaveTextContent("Health history could not be loaded.");
  });

  it("does not change the shared history context when a record-entry modal selects another batch", async () => {
    const context = createContext();
    renderHealth(context);
    await waitFor(() => expect(context.loadHealthForBatch).toHaveBeenCalledWith("batch-1"));

    fireEvent.click(screen.getByRole("button", { name: "Record drug use" }));
    const dialog = screen.getByRole("dialog", { name: "Drug record" });
    fireEvent.change(dialog.querySelector("select"), { target: { value: "batch-2" } });

    expect(context.setDrugForm).toHaveBeenCalledWith({
      ...context.drugForm,
      batchId: "batch-2",
    });
    expect(context.loadHealthForBatch).toHaveBeenCalledTimes(1);
    expect(context.setHealthBatchId).not.toHaveBeenCalled();
  });
});
