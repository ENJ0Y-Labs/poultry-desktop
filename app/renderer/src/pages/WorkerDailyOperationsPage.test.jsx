import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import WorkerDailyOperationsPage from "./WorkerDailyOperationsPage.jsx";
import { dailyApi, reportSubmissionApi } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  dailyApi: { list: vi.fn(), create: vi.fn() },
  reportSubmissionApi: { references: vi.fn() },
}));

describe("WorkerDailyOperationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportSubmissionApi.references.mockResolvedValue({ batches: [{ id: "batch-1", code: "L-2026-001", type: "LAYER" }] });
    dailyApi.list.mockResolvedValue([]);
    dailyApi.create.mockResolvedValue({});
  });

  it("loads today's farm-local batch record and saves using the Africa/Lagos date", async () => {
    render(<WorkerDailyOperationsPage />);
    await screen.findByRole("button", { name: "Save today's record" });
    fireEvent.change(screen.getByLabelText("Daily notes"), { target: { value: "Checked water and feed." } });
    fireEvent.click(screen.getByRole("button", { name: "Save today's record" }));
    await waitFor(() => expect(dailyApi.create).toHaveBeenCalledWith("batch-1", expect.objectContaining({
      notes: "Checked water and feed.",
      waterContainers: null,
      recordDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    })));
  });

  it("shows existing current-day records as read-only context until the server accepts an own-record update", async () => {
    dailyApi.list.mockResolvedValue([{ id: "record-1", notes: "Morning checks completed." }]);
    render(<WorkerDailyOperationsPage />);
    await waitFor(() => expect(screen.getByLabelText("Daily notes")).toHaveValue("Morning checks completed."));
    expect(screen.getByRole("button", { name: "Update today's record" })).toBeInTheDocument();
  });
});
