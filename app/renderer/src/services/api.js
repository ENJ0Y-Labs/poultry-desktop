const configuredApiBase = import.meta.env?.VITE_API_BASE_URL;

function signalBackendUnavailable() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("pomas:backend-unavailable"));
  }
}

function dateRangeQuery(from, to) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  return query ? "?" + query : "";
}

function dateRangeExportQuery(from, to, periodProfitMinor) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (periodProfitMinor != null) params.set("periodProfitMinor", String(periodProfitMinor));
  const query = params.toString();
  return query ? "?" + query : "";
}

// Error codes for classifying backend communication failures.
export const BackendErrorCode = Object.freeze({
  URL_UNAVAILABLE: "BACKEND_URL_UNAVAILABLE",
  UNAVAILABLE: "BACKEND_UNAVAILABLE",
  REQUEST_FAILED: "REQUEST_FAILED",
});

const IPC_RETRY_COUNT = 3;
const IPC_RETRY_DELAY_MS = 300;

/**
 * Resolves the API base URL.
 *
 * Desktop mode: the URL MUST come from the Electron main process via IPC.
 *   - No hardcoded port fallback. If IPC fails, retry up to IPC_RETRY_COUNT times.
 *   - If all retries fail, throw BACKEND_URL_UNAVAILABLE (not BACKEND_UNAVAILABLE).
 *   - The URL is re-resolved on every call so backend restarts are picked up.
 *
 * Browser-only mode: use configuredApiBase or the default development port.
 */
async function getApiBase() {
  const isDesktop = typeof window.poultryDesktop?.getApiBaseUrl === "function";

  if (isDesktop) {
    for (let attempt = 0; attempt < IPC_RETRY_COUNT; attempt++) {
      try {
        const desktopBase = await window.poultryDesktop.getApiBaseUrl();
        if (desktopBase) {
          const normalized = desktopBase.replace(/\/+$/, "");
          return normalized.endsWith("/api/v1") ? normalized : normalized + "/api/v1";
        }
      } catch {
        // IPC may fail while Electron is still starting; retry before reporting the URL unavailable.
      }
      if (attempt < IPC_RETRY_COUNT - 1) {
        await new Promise(resolve => setTimeout(resolve, IPC_RETRY_DELAY_MS));
      }
    }
    throw new ApiError(
      "BACKEND_URL_UNAVAILABLE",
      "The desktop backend URL is temporarily unavailable. The local backend may still be starting. The current screen will remain open during recovery.",
      503,
    );
  }

  // Production browser mode is served by Spring Boot from the same origin as its API.
  // Only the Vite development workflow uses the explicit loopback backend URL.
  const browserHost = window.location.hostname;
  const isBrowserDevelopment = ["localhost", "127.0.0.1"].includes(browserHost)
    && ["5173", "4173"].includes(window.location.port);
  const configured = configuredApiBase || (isBrowserDevelopment
    ? "http://127.0.0.1:18942"
    : window.location.origin);
  const normalized = configured.replace(/\/+$/, "");
  return normalized.endsWith("/api/v1") ? normalized : normalized + "/api/v1";
}

export const connectionApi = {
  async check() {
    try {
      const response = await fetch((await getApiBase()) + "/health", { credentials: "include", signal: AbortSignal.timeout(2000) });
      const health = await response.json().catch(() => ({}));
      return response.ok && health.schema === "VALID";
    } catch {
      return false;
    }
  },
};

export class ApiError extends Error {
  constructor(code, message, status, details) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  let apiBase;
  try {
    apiBase = await getApiBase();
  } catch (error) {
    // IPC URL resolution failed in desktop mode. The backend may still be starting.
    // Do NOT signal backend unavailable — this is a URL resolution failure, not a
    // network failure. The backend process may still be running.
    if (error instanceof ApiError && error.code === "BACKEND_URL_UNAVAILABLE") {
      throw error;
    }
    // Unexpected error during URL resolution
    throw new ApiError(
      "BACKEND_URL_UNAVAILABLE",
      "The desktop backend URL could not be resolved. The local backend may still be starting.",
      503,
    );
  }

  let response;
  try {
    response = await fetch(apiBase + path, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", ...(options.headers || {}) },
      signal: options.signal || AbortSignal.timeout(120000),
    });
  } catch {
    // Network connection failure (backend truly unreachable)
    signalBackendUnavailable();
    throw new ApiError(
      "BACKEND_UNAVAILABLE",
      "The local backend is not responding. Retry the connection when the backend is available. The current screen will remain open during recovery.",
      503,
    );
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status >= 500) signalBackendUnavailable();
    throw new ApiError(
      body?.error?.code || "REQUEST_FAILED",
      body?.error?.message || "Request failed.",
      response.status,
      body?.error?.details,
    );
  }

  const method = String(options.method || "GET").toUpperCase();
  if (method !== "GET" && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path, method },
    }));
  }
  return body.data;
}


async function uploadRequest(path, formData) {
  const apiBase = await getApiBase();
  let response;
  try {
    response = await fetch(apiBase + path, {
      method: "POST", body: formData, credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    signalBackendUnavailable();
    throw new ApiError("BACKEND_UNAVAILABLE", "The local backend is not responding.", 503);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(body?.error?.code || "REQUEST_FAILED",
    body?.error?.message || "Upload failed.", response.status, body?.error?.details);
  window.dispatchEvent(new CustomEvent("pomas:data-mutated", { detail: { path, method: "POST" } }));
  return body.data;
}

async function downloadRequest(path) {
  const apiBase = await getApiBase();
  let response;
  try {
    response = await fetch(apiBase + path, {
      credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" },
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    signalBackendUnavailable();
    throw new ApiError("BACKEND_UNAVAILABLE", "The local backend is not responding.", 503);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body?.error?.code || "REQUEST_FAILED", body?.error?.message || "Download failed.", response.status);
  }
  return response.blob();
}

export const farmApi = {
  get: () => request("/farm"),
  create: (data) => request("/farm", { method: "POST", body: JSON.stringify(data) }),
  update: (data) => request("/farm", { method: "PUT", body: JSON.stringify(data) }),
  getSettings: () => request("/farm/settings"),
  updateSettings: (data) => request("/farm/settings", { method: "PUT", body: JSON.stringify(data) }),
  listHouses: () => request("/farm/houses"),
  createHouse: (data) => request("/farm/houses", { method: "POST", body: JSON.stringify(data) }),
  updateHouse: (id, data) => request("/farm/houses/" + id, { method: "PUT", body: JSON.stringify(data) }),
};

export const costApi = {
  get: (batchId, asOf) => request("/batches/" + batchId + "/costs" + (asOf ? "?asOf=" + asOf : "")),
  add: (batchId, data) => request("/batches/" + batchId + "/costs", { method: "POST", body: JSON.stringify(data) }),
};

export const batchApi = {
  list: () => request("/batches"),
  get: (id) => request("/batches/" + id),
  create: (data, idempotencyKey) => request("/batches", { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(data) }),
  cancel: (id, reason) => request("/batches/" + id + "/cancel", { method: "POST", body: JSON.stringify({ reason }) }),
  updateSetup: (id, data) => request("/batches/" + id + "/setup", { method: "PUT", body: JSON.stringify(data) }),
  markSold: (id) => request("/batches/" + id + "/sold", { method: "POST" }),
  reopen: (id, reason) => request("/batches/" + id + "/reopen", { method: "POST", body: JSON.stringify({ reason }) }),
};

export const feedApi = {
  listTypes: () => request("/feed/types"),
  createType: (data) => request("/feed/types", { method: "POST", body: JSON.stringify(data) }),
  updateType: (id, data) => request("/feed/types/" + id, { method: "PUT", body: JSON.stringify(data) }),
  archiveType: (id) => request("/feed/types/" + id + "/archive", { method: "POST" }),
  updateConversion: (id, kgPerUnit) => request("/feed/types/" + id + "/conversion", { method: "PUT", body: JSON.stringify({ kgPerUnit }) }),
  openingBalances: (feedTypeId) => request("/feed/types/" + feedTypeId + "/opening-balances"),
  createOpeningBalance: (data) => request("/feed/opening-balances", { method: "POST", body: JSON.stringify(data) }),
  purchase: (data) => request("/feed/purchases", { method: "POST", body: JSON.stringify(data) }),
  purchases: () => request("/feed/purchases"),
  sales: (asOf) => request("/feed/sales" + (asOf ? "?asOf=" + asOf : "")),
  createSale: (data, idempotencyKey) => request("/feed/sales", { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(data) }),
  reverseSale: (id, reason) => request("/feed/sales/" + encodeURIComponent(id) + "/reverse", { method: "POST", body: JSON.stringify({ reason }) }),
  usageHistory: (params = {}) => {
    const query = new URLSearchParams();
    for (const key of ["batchId", "feedTypeId", "from", "to", "limit", "offset"]) {
      if (params[key] !== undefined && params[key] !== null && params[key] !== "") query.set(key, String(params[key]));
    }
    return request("/feed/usage" + (query.toString() ? "?" + query.toString() : ""));
  },
  inventory: (asOf) => request("/feed/inventory" + (asOf ? "?asOf=" + asOf : "")),
  use: (batchId, data) => request("/feed/batches/" + batchId + "/usage", { method: "POST", body: JSON.stringify(data) }),
  batchCost: (batchId, asOf) => request("/feed/batches/" + batchId + "/cost" + (asOf ? "?asOf=" + asOf : "")),
};

export const populationApi = {
  markEstimated: (batchId, reason) => request("/batches/" + batchId + "/population-confidence/estimated", { method: "POST", body: JSON.stringify({ reason }) }),
  adjustments: (batchId) => request("/batches/" + batchId + "/population-adjustments"),
  adjust: (batchId, data) => request("/batches/" + batchId + "/population-adjustments", { method: "POST", body: JSON.stringify(data) }),
  mortality: (batchId, data) => request("/batches/" + batchId + "/mortality", { method: "POST", body: JSON.stringify(data) }),
  culling: (batchId, data) => request("/batches/" + batchId + "/culling", { method: "POST", body: JSON.stringify(data) }),
};

export const dailyApi = {
  create: (batchId, data) => request("/batches/" + batchId + "/daily-records", { method: "POST", body: JSON.stringify(data) }),
  get: (batchId, date) => request("/batches/" + batchId + "/daily-records/" + date),
  list: (batchId, from, to) => request("/batches/" + batchId + "/daily-records" + (from || to ? "?from=" + encodeURIComponent(from || "") + "&to=" + encodeURIComponent(to || "") : "")),
};

export const healthApi = {
  add: (batchId, data) => request("/batches/" + batchId + "/health", { method: "POST", body: JSON.stringify(data) }),
  listHealth: (batchId) => request("/batches/" + batchId + "/health"),
  addDrug: (batchId, data) => request("/batches/" + batchId + "/drugs", { method: "POST", body: JSON.stringify(data) }),
  listDrugs: (batchId) => request("/batches/" + batchId + "/drugs"),
  addVaccination: (batchId, data) => request("/batches/" + batchId + "/vaccinations", { method: "POST", body: JSON.stringify(data) }),
  listVaccinations: (batchId) => request("/batches/" + batchId + "/vaccinations"),
};

export const eggApi = {
  addCollection: (batchId, data) => request("/batches/" + batchId + "/eggs/collections", { method: "POST", body: JSON.stringify(data) }),
  listCollections: (batchId, asOf) => request("/batches/" + batchId + "/eggs/collections" + (asOf ? "?asOf=" + asOf : "")),
  addSale: (batchId, data) => request("/batches/" + batchId + "/eggs/sales", { method: "POST", body: JSON.stringify(data) }),
  listSales: (batchId, asOf) => request("/batches/" + batchId + "/eggs/sales" + (asOf ? "?asOf=" + asOf : "")),
  inventory: (batchId, asOf) => request("/batches/" + batchId + "/eggs/inventory" + (asOf ? "?asOf=" + asOf : "")),
};

export const broilerApi = {
  addWeight: (batchId, data) => request("/batches/" + batchId + "/broiler/weights", { method: "POST", body: JSON.stringify(data) }),
  weights: (batchId, asOf) => request("/batches/" + batchId + "/broiler/weights" + (asOf ? "?asOf=" + asOf : "")),
  undoWeight: (batchId, weightId, reason) => request("/batches/" + batchId + "/broiler/weights/" + encodeURIComponent(weightId) + "/undo", { method: "POST", body: JSON.stringify({ reason }) }),
  growth: (batchId, asOf) => request("/batches/" + batchId + "/broiler/growth" + (asOf ? "?asOf=" + asOf : "")),
  addSale: (batchId, data) => request("/batches/" + batchId + "/broiler/sales", { method: "POST", body: JSON.stringify(data) }),
  sales: (batchId, asOf) => request("/batches/" + batchId + "/broiler/sales" + (asOf ? "?asOf=" + asOf : "")),
};

export const pricingApi = {
  settings: () => request("/pricing/settings"),
  updateSettings: (data) => request("/pricing/settings", { method: "PUT", body: JSON.stringify(data) }),
  price: (batchId, quantity, asOf) => request("/pricing/batches/" + batchId + "?quantity=" + encodeURIComponent(quantity) + (asOf ? "&asOf=" + encodeURIComponent(asOf) : "")),
};

export const expenseCategoryApi = {
  list: () => request("/expense-categories"),
  create: (data) => request("/expense-categories", { method: "POST", body: JSON.stringify(data) }),
  archive: (id) => request("/expense-categories/" + id + "/archive", { method: "POST" }),
};

export const expenseApi = {
  list: (batchId) => request("/expenses" + (batchId ? "?batchId=" + encodeURIComponent(batchId) : "")),
  create: (data) => request("/expenses", { method: "POST", body: JSON.stringify(data) }),
};

export const inventoryApi = {
  listItems: () => request("/inventory/items"),
  createItem: (data) => request("/inventory/items", { method: "POST", body: JSON.stringify(data) }),
  updateItem: (id, data) => request("/inventory/items/" + id, { method: "PUT", body: JSON.stringify(data) }),
  archiveItem: (id) => request("/inventory/items/" + id + "/archive", { method: "POST" }),
  listMovements: (itemId, asOf) => {
    const query = new URLSearchParams();
    if (itemId) query.set("itemId", itemId);
    if (asOf) query.set("asOf", asOf);
    return request("/inventory/movements" + (query.toString() ? "?" + query.toString() : ""));
  },
  recordMovement: (itemId, data) => request("/inventory/items/" + itemId + "/movements", { method: "POST", body: JSON.stringify(data) }),
  purchaseItem: (itemId, data) => request("/inventory/items/" + itemId + "/purchases", { method: "POST", body: JSON.stringify(data) }),
};

export const supplierApi = {
  list: () => request("/suppliers"),
  create: (data) => request("/suppliers", { method: "POST", body: JSON.stringify(data) }),
  update: (id, data) => request("/suppliers/" + id, { method: "PUT", body: JSON.stringify(data) }),
  archive: (id) => request("/suppliers/" + id + "/archive", { method: "POST" }),
};

export const customerApi = {
  list: () => request("/customers"),
  create: (data) => request("/customers", { method: "POST", body: JSON.stringify(data) }),
  update: (id, data) => request("/customers/" + id, { method: "PUT", body: JSON.stringify(data) }),
};

export const salesApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    if (params.batchId) query.set("batchId", params.batchId);
    if (params.customerId) query.set("customerId", params.customerId);
    if (params.saleType) query.set("saleType", params.saleType);
    if (params.asOf) query.set("asOf", params.asOf);
    return request("/sales" + (query.toString() ? "?" + query.toString() : ""));
  },
};

export const accountApi = {
  get: () => request("/account"),
  update: (data) => request("/account", { method: "PUT", body: JSON.stringify(data) }),
};

export const settingsApi = {
  application: () => request("/settings/application"),
  updateApplication: (data) => request("/settings/application", { method: "PUT", body: JSON.stringify(data) }),
  backup: () => request("/settings/backup"),
  updateBackup: (data) => request("/settings/backup", { method: "PUT", body: JSON.stringify(data) }),
};

export const authApi = {
  status: () => request("/auth/status"),
  setup: (data) => request("/auth/setup", { method: "POST", body: JSON.stringify(data) }),
  login: (data) => request("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request("/auth/me"),
};

export const productionTrendApi = {
  layerHdp: (batchId, from, to) => request("/batches/" + encodeURIComponent(batchId) + "/production-trends/layer-hdp" + dateRangeQuery(from, to)),
  broilerAverageWeight: (batchId, from, to) => request("/batches/" + encodeURIComponent(batchId) + "/production-trends/broiler-average-weight" + dateRangeQuery(from, to)),
};

export const dashboardApi = {
  farm: (asOf, from, to) => request("/dashboard" + (from || to ? dateRangeQuery(from, to) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  batch: (id, asOf) => request("/batches/" + id + "/dashboard" + (asOf ? "?asOf=" + encodeURIComponent(asOf) : "")),
};

export const attentionApi = {
  list: (asOf) => request("/attention" + (asOf ? "?asOf=" + encodeURIComponent(asOf) : "")),
};

async function downloadText(path) {
  let response;
  try {
    response = await fetch((await getApiBase()) + path, { credentials: "include", signal: AbortSignal.timeout(120000) });
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw new ApiError("EXPORT_TIMEOUT", "The report is taking longer than expected. Try a narrower report scope or retry when the farm is idle.", 504);
    }
    signalBackendUnavailable();
    throw new ApiError("BACKEND_UNAVAILABLE", "The local backend is not responding. Retry the connection when the backend is available. The current screen will remain open during recovery.", 503);
  }
  if (!response.ok) {
    if (response.status >= 500) signalBackendUnavailable();
    const payload = await response.json().catch(() => null);
    const message = payload?.error?.message || "Report export failed (HTTP " + response.status + ").";
    throw new ApiError("EXPORT_FAILED", message, response.status);
  }
  return response.text();
}

async function downloadBlob(path) {
  let response;
  try {
    response = await fetch((await getApiBase()) + path, { credentials: "include", signal: AbortSignal.timeout(120000) });
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw new ApiError("EXPORT_TIMEOUT", "The report is taking longer than expected. Try a narrower report scope or retry when the farm is idle.", 504);
    }
    signalBackendUnavailable();
    throw new ApiError("BACKEND_UNAVAILABLE", "The local backend is not responding. Retry the connection when the backend is available. The current screen will remain open during recovery.", 503);
  }
  if (!response.ok) {
    if (response.status >= 500) signalBackendUnavailable();
    const payload = await response.json().catch(() => null);
    const message = payload?.error?.message || "Report export failed (HTTP " + response.status + ").";
    throw new ApiError("EXPORT_FAILED", message, response.status);
  }
  return response.blob();
}

export const reportApi = {
  farm: (asOf, from, to) => request("/reports/farm" + (from || to ? dateRangeQuery(from, to) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  batch: (id, asOf, from, to) => request("/reports/batches/" + id + (from || to ? dateRangeQuery(from, to) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  compare: (ids, from, to) => {
    const params = new URLSearchParams();
    ids.forEach(id => params.append("batchIds", id));
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return request("/reports/batches/compare?" + params.toString());
  },
  farmCsv: (asOf, from, to, periodProfitMinor) => downloadText("/reports/farm.csv" + (from || to ? dateRangeExportQuery(from, to, periodProfitMinor) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  batchCsv: (id, asOf, from, to, periodProfitMinor) => downloadText("/reports/batches/" + id + ".csv" + (from || to ? dateRangeExportQuery(from, to, periodProfitMinor) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  farmPdf: (asOf, from, to, periodProfitMinor) => downloadBlob("/reports/farm.pdf" + (from || to ? dateRangeExportQuery(from, to, periodProfitMinor) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
  batchPdf: (id, asOf, from, to, periodProfitMinor) => downloadBlob("/reports/batches/" + id + ".pdf" + (from || to ? dateRangeExportQuery(from, to, periodProfitMinor) : (asOf ? "?asOf=" + encodeURIComponent(asOf) : ""))),
};

export const auditApi = {
  list: (limit = 100, from, to) => { const params = new URLSearchParams({ limit: String(limit) }); if (from) params.set("from", from); if (to) params.set("to", to); return request("/audit?" + params.toString()); },
};

export const backupApi = {
  create: (directory) => request("/backup", { method: "POST", body: JSON.stringify({ directory }) }),
  validate: (file) => request("/backup/validate", { method: "POST", body: JSON.stringify({ file }) }),
};


export const csvImportApi = {
  previewBatchRecords: (records) => request("/imports/csv/batches/preview", { method: "POST", body: JSON.stringify({ module: "batches", records }) }),
  importBatchRecords: (records) => request("/imports/csv/batches", { method: "POST", body: JSON.stringify({ module: "batches", records }) }),
  importRecords: (module, records) => request("/imports/csv", { method: "POST", body: JSON.stringify({ module, records }) }),
  previewOperationalRecords: (module, records) => request("/imports/csv/operational/preview", { method: "POST", body: JSON.stringify({ module, records }) }),
  importOperationalRecords: (module, records) => request("/imports/csv/operational", { method: "POST", body: JSON.stringify({ module, records }) }),
  previewFeedRecords: (module, records) => request("/imports/csv/feed/preview", { method: "POST", body: JSON.stringify({ module, records }) }),
  importFeedRecords: (module, records) => request("/imports/csv/feed", { method: "POST", body: JSON.stringify({ module, records }) }),
  previewProductionRecords: (module, records) => request("/imports/csv/production/preview", { method: "POST", body: JSON.stringify({ module, records }) }),
  importProductionRecords: (module, records) => request("/imports/csv/production", { method: "POST", body: JSON.stringify({ module, records }) }),
  previewHealthRecords: (module, records) => request("/imports/csv/health/preview", { method: "POST", body: JSON.stringify({ module, records }) }),
  importHealthRecords: (module, records) => request("/imports/csv/health", { method: "POST", body: JSON.stringify({ module, records }) }),
  salesImportHistory: () => request("/imports/csv/sales/history"),
  previewSalesRecords: (records) => request("/imports/csv/sales/preview", { method: "POST", body: JSON.stringify({ module: "sales", records }) }),
  importSalesRecords: (records) => request("/imports/csv/sales", { method: "POST", body: JSON.stringify({ module: "sales", records }) }),
};

export const reportSubmissionApi = {
  create: (data, idempotencyKey) => request("/submissions", {
    method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(data),
  }),
  save: (id, data) => request("/submissions/" + encodeURIComponent(id), {
    method: "PUT", body: JSON.stringify(data),
  }),
  submit: (id, idempotencyKey) => request("/submissions/" + encodeURIComponent(id) + "/submit", {
    method: "POST", headers: { "Idempotency-Key": idempotencyKey },
  }),
  mine: () => request("/submissions"),
  references: () => request("/submissions/references"),
  get: (id) => request("/submissions/" + encodeURIComponent(id)),
  comment: (id, body) => request("/review/submissions/" + encodeURIComponent(id) + "/comments", {
    method: "POST", body: JSON.stringify({ body }),
  }),
};



export const reportReviewApi = {
  queue: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    const query = params.toString();
    return request("/review/queue" + (query ? "?" + query : ""));
  },
  managers: () => request("/review/managers"),
  get: (id) => request("/review/submissions/" + encodeURIComponent(id)),
  assign: (id, managerId) => request("/review/submissions/" + encodeURIComponent(id) + "/assign", {
    method: "POST", body: JSON.stringify({ managerId }),
  }),
  comment: (id, body) => request("/review/submissions/" + encodeURIComponent(id) + "/comments", {
    method: "POST", body: JSON.stringify({ body }),
  }),
  decide: (id, decision, reason) => request("/review/submissions/" + encodeURIComponent(id) + "/decision", {
    method: "POST", body: JSON.stringify({ decision, reason }),
  }),
  overrideWarning: (id, checkId, reason) => request("/review/submissions/" + encodeURIComponent(id)
    + "/checks/" + encodeURIComponent(checkId) + "/override", {
      method: "POST", body: JSON.stringify({ reason }),
    }),
  merge: (id, operationKey) => request("/review/submissions/" + encodeURIComponent(id) + "/merge", {
    method: "POST", headers: { "Idempotency-Key": operationKey },
  }),
  correctWeight: (id, payload) => request("/review/submissions/" + encodeURIComponent(id) + "/corrections/weight", {
    method: "POST", body: JSON.stringify(payload),
  }),
  notifications: () => request("/review/notifications"),
  markNotificationRead: id => request("/review/notifications/" + encodeURIComponent(id) + "/read", { method: "PATCH" }),
};

export const adminUserApi = {
  list: () => request("/admin/users"),
  create: (data) => request("/admin/users", { method: "POST", body: JSON.stringify(data) }),
  changeRole: (id, role) => request("/admin/users/" + encodeURIComponent(id) + "/role", {
    method: "PATCH", body: JSON.stringify({ role }),
  }),
  changeStatus: (id, status) => request("/admin/users/" + encodeURIComponent(id) + "/status", {
    method: "PATCH", body: JSON.stringify({ status }),
  }),
  resetPassword: (id, password) => request("/admin/users/" + encodeURIComponent(id) + "/password-reset", {
    method: "POST", body: JSON.stringify({ password }),
  }),
};


export const incidentApi = {
  list: () => request("/incidents"),
  create: payload => request("/incidents", { method: "POST", body: JSON.stringify(payload) }),
  acknowledge: id => request("/incidents/" + encodeURIComponent(id) + "/acknowledge", { method: "POST" }),
  resolve: (id, notes) => request("/incidents/" + encodeURIComponent(id) + "/resolve", {
    method: "POST", body: JSON.stringify({ notes }),
  }),
  escalate: (id, notes) => request("/incidents/" + encodeURIComponent(id) + "/escalate", {
    method: "POST", body: JSON.stringify({ notes }),
  }),
};



export const reportAttachmentApi = {
  upload: (submissionId, file) => {
    const form = new FormData();
    form.append("file", file);
    return uploadRequest("/submissions/" + encodeURIComponent(submissionId) + "/attachments", form);
  },
  list: submissionId => request("/submissions/" + encodeURIComponent(submissionId) + "/attachments"),
  download: (submissionId, attachmentId) => downloadRequest(
    "/submissions/" + encodeURIComponent(submissionId) + "/attachments/" + encodeURIComponent(attachmentId),
  ),
};


export const reportingConfigApi = {
  schedules: () => request("/review/reporting/schedules"),
  createSchedule: payload => request("/review/reporting/schedules", { method: "POST", body: JSON.stringify(payload) }),
  setScheduleEnabled: (id, enabled) => request("/review/reporting/schedules/" + encodeURIComponent(id) + "/enabled", {
    method: "PATCH", body: JSON.stringify({ enabled }),
  }),
  thresholds: () => request("/review/reporting/thresholds"),
  createThreshold: payload => request("/review/reporting/thresholds", { method: "POST", body: JSON.stringify(payload) }),
  setThresholdEnabled: (id, enabled) => request("/review/reporting/thresholds/" + encodeURIComponent(id) + "/enabled", {
    method: "PATCH", body: JSON.stringify({ enabled }),
  }),
  missing: () => request("/review/reporting/missing"),
};


export const factoryResetApi = {
  status: () => request("/factory-reset/status"),
  enrollPin: payload => request("/factory-reset/pin", { method: "PUT", body: JSON.stringify(payload) }),
  reset: payload => request("/factory-reset", { method: "POST", body: JSON.stringify(payload) }),
};
