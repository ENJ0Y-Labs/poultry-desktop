import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import MyReportsPage from "./MyReportsPage.jsx";
import { reportAttachmentApi, reportSubmissionApi } from "../services/api.js";

const fixtures = vi.hoisted(() => ({
  draft: {
    id: "submission-1",
    title: "Morning mortality",
    reportType: "MORTALITY",
    lifecycleStatus: "DRAFT",
    status: "DRAFT",
    currentVersion: 1,
    submittedVersion: null,
    versions: [{
      version: 1,
      title: "Morning mortality",
      payload: {
        eventDate: "2026-11-26",
        batchId: "batch-1",
        quantity: 2,
        reason: "",
        notes: "",
      },
      createdAt: "2026-11-26T08:00:00Z",
    }],
    history: [],
    comments: [],
  },
}));

vi.mock("../services/api.js", () => ({
  reportAttachmentApi: {
    list: vi.fn().mockResolvedValue([]),
    upload: vi.fn(),
    download: vi.fn(),
  },
  reportSubmissionApi: {
    mine: vi.fn().mockResolvedValue([]),
    references: vi.fn().mockResolvedValue({
      batches: [{ id: "batch-1", code: "LAYER-01", type: "LAYER" }],
      feedTypes: [],
    }),
    create: vi.fn(),
    save: vi.fn(),
    submit: vi.fn(),
    get: vi.fn(),
    comment: vi.fn(),
  },
}));
vi.mock("../utils/moneyInput.js", () => ({
  parseNairaToKobo: value => Math.round(Number(value) * 100),
}));

function fillMortalityForm() {
  if (!screen.queryByLabelText("Report title")) {
    fireEvent.click(screen.getByRole("button", { name: /^Mortality/ }));
  }
  fireEvent.change(screen.getByLabelText("Report title"), { target: { value: "Morning mortality" } });
  fireEvent.change(screen.getByLabelText("Batch / flock"), { target: { value: "batch-1" } });
  fireEvent.change(screen.getByLabelText("Number of birds"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Time of event"), { target: { value: "08:00" } });
}

describe("MyReportsPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    reportSubmissionApi.mine.mockResolvedValue([]);
    reportSubmissionApi.references.mockResolvedValue({
      batches: [{ id: "batch-1", code: "LAYER-01", type: "LAYER" }],
      feedTypes: [],
    });
  });

  it("persists an offline draft locally without creating or submitting a server report", async () => {
    reportSubmissionApi.mine.mockRejectedValue(new Error("The local backend is not responding."));
    render(<MyReportsPage userId="worker-1" />);
    await screen.findByText(/No reports yet/);
    expect(screen.queryByLabelText("Report title")).not.toBeInTheDocument();
    fillMortalityForm();
    expect(screen.getByRole("dialog", { name: "New Mortality" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Local draft")).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem("pomas:report-submission-drafts:worker-1"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      reportType: "MORTALITY",
      title: "Morning mortality",
      fields: { batchId: "batch-1", quantity: "2" },
    });
    expect(reportSubmissionApi.create).not.toHaveBeenCalled();
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
  });

  it("syncs Save draft to the backend but does not submit it", async () => {
    reportSubmissionApi.create.mockResolvedValue(fixtures.draft);
    reportSubmissionApi.mine.mockResolvedValue([{
      id: "submission-1",
      title: "Morning mortality",
      reportType: "MORTALITY",
      lifecycleStatus: "DRAFT",
      status: "DRAFT",
      currentVersion: 1,
      updatedAt: "2026-11-26T08:00:00Z",
    }]);

    render(<MyReportsPage userId="worker-1" />);
    await screen.findByRole("button", { name: "View" });
    fillMortalityForm();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(reportSubmissionApi.create).toHaveBeenCalledTimes(1));
    expect(reportSubmissionApi.create.mock.calls[0][0]).toMatchObject({
      reportType: "MORTALITY",
      title: "Morning mortality",
      payload: { eventDate: expect.any(String), batchId: "batch-1", quantity: 2 },
    });
    expect(reportSubmissionApi.create.mock.calls[0][1]).toMatch(/[a-z0-9-]{8,}/i);
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
    expect(await screen.findByText(/Draft saved on this device and to the farm computer/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("pomas:report-submission-drafts:worker-1"))[0].serverId).toBe("submission-1");
  });

  it("lets a Worker submit from the phone browser through the existing review workflow", async () => {
    reportSubmissionApi.create.mockResolvedValue(fixtures.draft);
    reportSubmissionApi.submit.mockResolvedValue({
      ...fixtures.draft,
      status: "PENDING_REVIEW",
      lifecycleStatus: "SUBMITTED",
      submittedVersion: 1,
    });

    render(<MyReportsPage userId="worker-1" />);
    expect(screen.getByText(/submit reports from this phone while connected to the farm computer on the same trusted Wi-Fi/i)).toBeInTheDocument();
    await screen.findByText(/No reports yet/);
    fillMortalityForm();
    fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));

    await waitFor(() => expect(reportSubmissionApi.create).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(reportSubmissionApi.submit).toHaveBeenCalledWith("submission-1", expect.any(String)));
    expect(await screen.findByText(/Report submitted/)).toBeInTheDocument();
    expect(localStorage.getItem("pomas:report-submission-drafts:worker-1")).toBe("[]");
  });

  it("reconciles an interrupted submit response using the persisted operation key", async () => {
    reportSubmissionApi.create.mockResolvedValue(fixtures.draft);
    reportSubmissionApi.get.mockResolvedValue(fixtures.draft);
    reportSubmissionApi.submit.mockRejectedValueOnce(new TypeError("Network connection was interrupted"));

    render(<MyReportsPage userId="worker-1" />);
    await screen.findByText(/No reports yet/);
    fillMortalityForm();
    fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));

    await waitFor(() => expect(reportSubmissionApi.submit).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/submission result is not confirmed/i)).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem("pomas:report-submission-drafts:worker-1"))[0];
    expect(saved).toMatchObject({
      serverId: "submission-1",
      submissionPending: true,
      submitIdempotencyKey: expect.any(String),
    });

    reportSubmissionApi.get.mockResolvedValue({
      ...fixtures.draft,
      lifecycleStatus: "SUBMITTED",
      status: "PENDING_REVIEW",
      submittedVersion: 1,
      submitOperationKey: saved.submitIdempotencyKey,
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry / check submission" }));

    await waitFor(() => expect(reportSubmissionApi.get).toHaveBeenCalledTimes(1));
    expect(reportSubmissionApi.submit).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Report submitted/)).toBeInTheDocument();
    expect(localStorage.getItem("pomas:report-submission-drafts:worker-1")).toBe("[]");
  });

  it("cleans up an interrupted submission after restart when the server confirms its key", async () => {
    localStorage.setItem("pomas:report-submission-drafts:worker-1", JSON.stringify([{
      id: "local-pending-1",
      serverId: "submission-1",
      idempotencyKey: "create-retry-key",
      submitIdempotencyKey: "submit-retry-key-0001",
      submissionPending: true,
      posted: false,
      reportType: "MORTALITY",
      title: "Recovered mortality report",
      fields: { eventDate: "2026-11-26", eventTime: "08:00", batchId: "batch-1", quantity: "2" },
      updatedAt: "2026-11-26T08:00:00Z",
    }]));
    reportSubmissionApi.mine.mockResolvedValue([{
      id: "submission-1",
      title: "Recovered mortality report",
      reportType: "MORTALITY",
      lifecycleStatus: "SUBMITTED",
      status: "PENDING_REVIEW",
      currentVersion: 1,
      submittedVersion: 1,
      submitOperationKey: "submit-retry-key-0001",
    }]);

    render(<MyReportsPage userId="worker-1" />);
    await screen.findByRole("button", { name: "View" });
    await waitFor(() => expect(localStorage.getItem("pomas:report-submission-drafts:worker-1")).toBe("[]"));
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
    expect(reportSubmissionApi.get).not.toHaveBeenCalled();
  });

  it("keeps a local recovery copy and does not attempt server sync while offline", async () => {
    reportSubmissionApi.mine.mockRejectedValue(new Error("The local backend is not responding."));

    render(<MyReportsPage userId="worker-1" />);
    fillMortalityForm();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Local draft")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("pomas:report-submission-drafts:worker-1"))).toHaveLength(1);
    expect(reportSubmissionApi.create).not.toHaveBeenCalled();
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
    expect(await screen.findByText(/Server sync will be available when the farm computer reconnects/)).toBeInTheDocument();
  });


  it("restores a previously synced draft from its local recovery copy while offline", async () => {
    reportSubmissionApi.mine.mockRejectedValue(new Error("The local backend is not responding."));
    localStorage.setItem("pomas:report-submission-drafts:worker-1", JSON.stringify([{
      id: "local-copy-1",
      serverId: "submission-1",
      idempotencyKey: "retry-key-0001",
      reportType: "MORTALITY",
      title: "Recovered mortality report",
      fields: {
        eventDate: "2026-11-26", eventTime: "08:00", batchId: "batch-1",
        quantity: "4", reason: "Injury", notes: "",
      },
      updatedAt: "2026-11-26T08:00:00Z",
    }]));
    localStorage.setItem("pomas:report-submission-references:worker-1", JSON.stringify({
      batches: [{ id: "batch-1", code: "LAYER-01", type: "LAYER" }],
      feedTypes: [],
    }));

    render(<MyReportsPage userId="worker-1" />);
    expect(await screen.findByText("Offline recovery copy")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open / reconcile" }));
    expect(screen.getByLabelText("Report title")).toHaveValue("Recovered mortality report");
    expect(screen.getByLabelText("Number of birds")).toHaveValue(4);
    expect(screen.getByLabelText("Time of event")).toHaveValue("08:00");
  });

  it("shows immutable version snapshots and activity history for a server report", async () => {
    reportSubmissionApi.mine.mockResolvedValue([{
      id: "submission-1",
      title: "Morning mortality",
      reportType: "MORTALITY",
      lifecycleStatus: "SUBMITTED",
      status: "PENDING_REVIEW",
      currentVersion: 2,
      submittedVersion: 2,
    }]);
    reportSubmissionApi.get.mockResolvedValue({
      ...fixtures.draft,
      lifecycleStatus: "SUBMITTED",
      status: "PENDING_REVIEW",
      currentVersion: 2,
      submittedVersion: 2,
      versions: [
        ...fixtures.draft.versions,
        {
          version: 2,
          title: "Morning mortality",
          payload: { eventDate: "2026-11-26", batchId: "batch-1", quantity: 3, reason: "Injury", notes: "" },
          createdAt: "2026-11-26T09:00:00Z",
        },
      ],
      history: [{ id: "event-1", event: "SUBMITTED", occurredAt: "2026-11-26T09:01:00Z" }],
      checks: [{ id: "check-1", code: "REPORT_DATA_VALIDATION", outcome: "BLOCKED", explanation: "Choose an active batch." }],
    });

    render(<MyReportsPage userId="worker-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "View" }));

    expect(await screen.findByText(/submitted version 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Version history/)).toBeInTheDocument();
    expect(screen.getByText(/Activity history/)).toBeInTheDocument();
    expect(screen.getByText("Choose an active batch.")).toBeInTheDocument();
    expect(screen.getByText("SUBMITTED")).toBeInTheDocument();
    expect(screen.getAllByText(/Morning mortality/).length).toBeGreaterThan(1);
  });

  it("saves edits to an existing server draft as a new version without submitting", async () => {
    const original = {
      ...fixtures.draft,
      versions: [{
        ...fixtures.draft.versions[0],
        payload: { eventDate: "2026-11-26", batchId: "batch-1", quantity: 2, reason: "", notes: "" },
      }],
    };
    reportSubmissionApi.mine.mockResolvedValue([{
      id: "submission-1", title: "Morning mortality", reportType: "MORTALITY",
      lifecycleStatus: "DRAFT", status: "DRAFT", currentVersion: 1,
    }]);
    reportSubmissionApi.get.mockResolvedValue(original);
    reportSubmissionApi.save.mockResolvedValue({
      ...original,
      currentVersion: 2,
      versions: [...original.versions, {
        version: 2, title: "Morning mortality",
        payload: { eventDate: "2026-11-26", batchId: "batch-1", quantity: 2, reason: "Injury", notes: "" },
      }],
    });

    render(<MyReportsPage userId="worker-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "View" }));
    fireEvent.change(await screen.findByLabelText("Suspected cause / reason"), { target: { value: "Injury" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(reportSubmissionApi.save).toHaveBeenCalledWith("submission-1", expect.objectContaining({
      reportType: "MORTALITY",
      payload: expect.objectContaining({ batchId: "batch-1", quantity: 2, reason: "Injury" }),
    })));
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
    expect(reportAttachmentApi.list).toHaveBeenCalledWith("submission-1");
  });
  it("uploads evidence to the current server draft version and shows the saved attachment", async () => {
    reportSubmissionApi.create.mockResolvedValue(fixtures.draft);
    reportSubmissionApi.get.mockResolvedValue(fixtures.draft);
    reportAttachmentApi.upload.mockResolvedValue({ id: "attachment-1" });
    reportAttachmentApi.list.mockResolvedValue([{
      id: "attachment-1",
      fileName: "mortality-photo.jpg",
      mimeType: "image/jpeg",
      fileSize: 2048,
      sha256: "a".repeat(64),
    }]);

    render(<MyReportsPage userId="worker-1" />);
    await screen.findByText(/No reports yet/);
    fillMortalityForm();
    fireEvent.change(screen.getByLabelText("Supporting evidence"), {
      target: { files: [new File(["evidence"], "mortality-photo.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload evidence" }));

    await waitFor(() => expect(reportAttachmentApi.upload).toHaveBeenCalledWith(
      "submission-1",
      expect.objectContaining({ name: "mortality-photo.jpg", type: "image/jpeg" }),
    ));
    expect(await screen.findByText("mortality-photo.jpg")).toBeInTheDocument();
    expect(reportAttachmentApi.list).toHaveBeenCalledWith("submission-1");
  });

  it("lets a Worker edit and resubmit a report returned by the Manager as a new version", async () => {
    const returned = {
      ...fixtures.draft,
      lifecycleStatus: "CHANGES_REQUESTED",
      status: "CHANGES_REQUESTED",
      currentVersion: 1,
      submittedVersion: 1,
      versions: [{
        ...fixtures.draft.versions[0],
        payload: {
          eventDate: "2026-11-26",
          batchId: "batch-1",
          quantity: 2,
          reason: "",
          notes: "",
        },
      }],
      decisions: [{
        id: "decision-1",
        version: 1,
        decision: "CHANGES_REQUESTED",
        reason: "Please verify the morning count.",
      }],
    };
    const resubmitted = {
      ...returned,
      lifecycleStatus: "SUBMITTED",
      status: "PENDING_REVIEW",
      currentVersion: 2,
      submittedVersion: 2,
      submitOperationKey: "worker-resubmit-key",
    };
    reportSubmissionApi.mine.mockResolvedValue([{
      id: "submission-1",
      title: "Morning mortality",
      reportType: "MORTALITY",
      lifecycleStatus: "CHANGES_REQUESTED",
      status: "CHANGES_REQUESTED",
      currentVersion: 1,
      submittedVersion: 1,
    }]);
    reportSubmissionApi.get.mockResolvedValue(returned);
    reportSubmissionApi.save.mockResolvedValue({
      ...returned,
      currentVersion: 2,
      versions: [...returned.versions, {
        version: 2,
        title: "Morning mortality",
        payload: { eventDate: "2026-11-26", batchId: "batch-1", quantity: 3, reason: "", notes: "" },
      }],
    });
    reportSubmissionApi.submit.mockResolvedValue(resubmitted);

    render(<MyReportsPage userId="worker-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(await screen.findByText(/changes requested/i)).toBeInTheDocument();
    expect(screen.getByText("Please verify the morning count.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Number of birds"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));

    await waitFor(() => expect(reportSubmissionApi.save).toHaveBeenCalledWith("submission-1", expect.objectContaining({
      reportType: "MORTALITY",
      payload: expect.objectContaining({ batchId: "batch-1", quantity: 3 }),
    })));
    await waitFor(() => expect(reportSubmissionApi.submit).toHaveBeenCalledWith("submission-1", expect.any(String)));
    expect(await screen.findByText(/Report submitted/)).toBeInTheDocument();
    expect(reportSubmissionApi.save.mock.invocationCallOrder[0]).toBeLessThan(
      reportSubmissionApi.submit.mock.invocationCallOrder[0],
    );
  });

  it("offers only the report cards the backend lists and opens the matching form", async () => {
    reportSubmissionApi.references.mockResolvedValue({
      batches: [{ id: "batch-1", code: "LAYER-01", type: "LAYER" }],
      feedTypes: [],
      reportTypes: ["MORTALITY", "EGG_COLLECTION"],
    });
    render(<MyReportsPage userId="worker-1" />);

    const group = await screen.findByRole("group", { name: "Choose a report to submit" });
    await waitFor(() => expect(group.querySelectorAll("button")).toHaveLength(2));
    expect(screen.getByRole("button", { name: /^Mortality/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: /^Culling/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Farm expense/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Egg collection/ }));
    expect(await screen.findByLabelText("Good eggs")).toBeInTheDocument();
    expect(screen.queryByLabelText("Number of birds")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Egg collection/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("falls back to every known report card when the backend sends no list", async () => {
    render(<MyReportsPage userId="worker-1" />);
    const group = await screen.findByRole("group", { name: "Choose a report to submit" });
    expect(group.querySelectorAll("button")).toHaveLength(12);
    expect(screen.getByRole("button", { name: /^Mortality/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows no report cards or composer when the backend explicitly offers no report types", async () => {
    reportSubmissionApi.references.mockResolvedValue({
      batches: [],
      feedTypes: [],
      reportTypes: [],
    });
    render(<MyReportsPage userId="worker-1" />);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "No report types are currently enabled for your account.",
    );
    expect(screen.queryByRole("group", { name: "Choose a report to submit" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Report title")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
    expect(reportSubmissionApi.create).not.toHaveBeenCalled();
    expect(reportSubmissionApi.submit).not.toHaveBeenCalled();
  });

});