import { describe, expect, it, vi, beforeEach } from "vitest";
import { authApi, attentionApi, reportApi, settingsApi, expenseCategoryApi, accountApi, populationApi, eggApi, productionTrendApi, connectionApi, csvImportApi } from "./api.js";

describe("API client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });


  it("uses the hosted browser origin for production LAN API requests", async () => {
    const originalWindow = window;
    vi.stubGlobal("window", {
      location: {
        hostname: "192.168.10.25",
        port: "18942",
        origin: "http://192.168.10.25:18942"
      }
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "UP", schema: "VALID" }), { status: 200 })
    );

    try {
      await expect(connectionApi.check()).resolves.toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        "http://192.168.10.25:18942/api/v1/health",
        expect.objectContaining({ credentials: "include" })
      );
    } finally {
      vi.stubGlobal("window", originalWindow);
    }
  });

  it("includes credentials so session cookies are sent", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { id: "user-1" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await authApi.me();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/me"),
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining({ "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }),
      })
    );
  });

  it("emits a dashboard invalidation event after a successful write", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { id: "mortality-1" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    const mutationHandler = vi.fn();
    window.addEventListener("pomas:data-mutated", mutationHandler);

    await populationApi.mortality("batch-1", {
      eventDate: "2026-10-26",
      quantity: 1,
      reason: "Test",
    });

    expect(mutationHandler).toHaveBeenCalledTimes(1);
    expect(mutationHandler.mock.calls[0][0].detail).toEqual({
      path: "/batches/batch-1/mortality",
      method: "POST",
    });
    window.removeEventListener("pomas:data-mutated", mutationHandler);
  });

  it("checks authentication status without requiring a session", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { authenticated: false, setupRequired: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(authApi.status()).resolves.toEqual({ authenticated: false, setupRequired: true });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/status"),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("loads backend-derived attention rows with credentials", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: true,
        data: [{
          type: "LOW_FEED_STOCK",
          severity: "WARNING",
          title: "Low feed stock",
          message: "Layer Mash has about 2.0 days of stock."
        }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const rows = await attentionApi.list("2026-10-03");

    expect(rows[0].type).toBe("LOW_FEED_STOCK");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/attention?asOf=2026-10-03"),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("loads settings and account endpoints", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { enabled: true, directory: "D:/backups", intervalMs: 86400000 } }), { status: 200 })
    );
    await settingsApi.backup();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/settings/backup"), expect.objectContaining({ credentials: "include" }));

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true, data: [{ id: "cat-1", name: "FEED", status: "ACTIVE" }] }), { status: 200 }));
    const categories = await expenseCategoryApi.list();
    expect(categories[0].name).toBe("FEED");

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true, data: { id: "u1", email: "owner@example.com", fullName: "Owner" } }), { status: 200 }));
    const account = await accountApi.get();
    expect(account.email).toBe("owner@example.com");
  });

  it("downloads a report PDF as a blob", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("%PDF-test", {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })
    );

    const blob = await reportApi.farmPdf("2026-10-03");

    expect(blob).toMatchObject({
      size: 9,
      type: "application/pdf",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/reports/farm.pdf?asOf=2026-10-03"),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("downloads a report CSV with the selected as-of date", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("\uFEFFfarm_name,as_of\nGrantino Farms,03/10/2026", {
        status: 200,
        headers: { "Content-Type": "text/csv;charset=UTF-8" },
      })
    );

    const csv = await reportApi.farmCsv("2026-10-03");

    expect(csv).toContain("Grantino Farms");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/reports/farm.csv?asOf=2026-10-03"),
      expect.objectContaining({ credentials: "include", signal: expect.any(AbortSignal) })
    );
  });

  it("returns an actionable timeout error for a slow report export", async () => {
    const timeout = new Error("The operation timed out");
    timeout.name = "TimeoutError";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(timeout);

    await expect(reportApi.farmCsv("2026-10-03")).rejects.toMatchObject({
      name: "ApiError",
      code: "EXPORT_TIMEOUT",
      status: 504,
      message: expect.stringContaining("narrower report scope"),
    });
  });

  it("preserves backend failure details for report exports", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: false,
        error: { code: "REPORT_EXPORT_FAILED", message: "A supported Unicode font is required." },
      }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(reportApi.farmPdf()).rejects.toMatchObject({
      name: "ApiError",
      code: "EXPORT_FAILED",
      status: 500,
      message: "A supported Unicode font is required.",
    });
  });

  it("emits a mutation event after a successful production write", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { id: "egg-1" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const handler = vi.fn();
    window.addEventListener("pomas:data-mutated", handler);

    await eggApi.addCollection("batch-1", {
      recordDate: "2026-10-26", good: 20, cracked: 1, notes: "",
    });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0].detail).toEqual({
      path: "/batches/batch-1/eggs/collections",
      method: "POST",
    });
    window.removeEventListener("pomas:data-mutated", handler);
  });

  it("calls the backend production-trend endpoints with the selected period", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { points: [] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await productionTrendApi.layerHdp("batch-1", "2026-10-01", "2026-10-26");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/batches/batch-1/production-trends/layer-hdp?from=2026-10-01&to=2026-10-26"),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("previews and imports historical health, drug, and vaccination records through the health CSV endpoints", async () => {
    const records = [{
      batch_code: "B-2026-001",
      record_date: "2026-10-09",
      vaccine: "Gumboro",
      dose: "1000 doses / 8 L water",
      quantity: "100",
      notes: "Day 8",
    }];
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        data: { module: "vaccinations", valid: true, rows: [{ rowNumber: 2, valid: true, duplicate: false, errors: [] }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        data: { module: "vaccinations", imported: 1, duplicates: 0, rejected: 0 },
      }), { status: 200 }));

    await expect(csvImportApi.previewHealthRecords("vaccinations", records)).resolves.toMatchObject({
      module: "vaccinations",
      valid: true,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(1,
      expect.stringContaining("/imports/csv/health/preview"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ module: "vaccinations", records }),
        credentials: "include",
      }),
    );

    await expect(csvImportApi.importHealthRecords("vaccinations", records)).resolves.toMatchObject({
      imported: 1,
      duplicates: 0,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2,
      expect.stringContaining("/imports/csv/health"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ module: "vaccinations", records }),
        credentials: "include",
      }),
    );
  });

  it("preserves structured backend errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: false,
        error: {
          code: "INSUFFICIENT_BIRDS",
          message: "The sale exceeds the available birds.",
          details: { available: 3 }
        }
      }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(authApi.me()).rejects.toMatchObject({
      name: "ApiError",
      code: "INSUFFICIENT_BIRDS",
      status: 409,
      message: "The sale exceeds the available birds.",
      details: { available: 3 },
    });
  });
  it("turns backend connection failures into a readable recovery error and connection-state event", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const outageHandler = vi.fn();
    window.addEventListener("pomas:backend-unavailable", outageHandler);

    await expect(authApi.me()).rejects.toMatchObject({
      name: "ApiError",
      code: "BACKEND_UNAVAILABLE",
      status: 503,
      message: "The local backend is not responding. Retry the connection when the backend is available. The current screen will remain open during recovery.",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/me"),
      expect.objectContaining({ credentials: "include", signal: expect.any(AbortSignal) })
    );
    expect(outageHandler).toHaveBeenCalledTimes(1);
    window.removeEventListener("pomas:backend-unavailable", outageHandler);
  });

});
