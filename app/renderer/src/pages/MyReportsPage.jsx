import { useCallback, useEffect, useMemo, useState } from "react";
import { reportAttachmentApi, reportSubmissionApi } from "../services/api.js";
import { parseNairaToKobo } from "../utils/moneyInput.js";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { Modal } from "../components/Modal.jsx";

const reportDefinitions = {
  DAILY_OPERATIONS: {
    label: "Daily operations",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Observation date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["notes", "What happened today?", "textarea", true],
      ["waterNotes", "Water observations", "textarea", false],
    ],
  },
  MORTALITY: {
    label: "Mortality",
    dateKey: "eventDate",
    fields: [
      ["eventDate", "Date observed", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["quantity", "Number of birds", "number", true],
      ["reason", "Suspected cause / reason", "text", false],
      ["notes", "Additional notes", "textarea", false],
    ],
  },
  CULLING: {
    label: "Culling",
    dateKey: "eventDate",
    fields: [
      ["eventDate", "Event date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["quantity", "Number of birds", "number", true],
      ["reason", "Reason for culling", "text", true],
      ["notes", "Additional notes", "textarea", false],
    ],
  },
  HEALTH_RECORD: {
    label: "Health observation",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Observation date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["conditionProblem", "Condition / problem", "text", true],
      ["description", "What did you observe?", "textarea", true],
      ["action", "Action taken", "textarea", true],
    ],
  },
  DRUG_TREATMENT: {
    label: "Drug / treatment",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Treatment date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["drug", "Drug / product", "text", true],
      ["quantity", "Quantity used", "number", true],
      ["costNaira", "Cost (₦)", "money", true],
      ["reason", "Reason / dosage notes", "textarea", true],
    ],
  },
  VACCINATION: {
    label: "Vaccination",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Vaccination date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["vaccine", "Vaccine", "text", true],
      ["dose", "Dose", "text", true],
      ["quantity", "Birds vaccinated", "number", true],
      ["notes", "Additional notes", "textarea", false],
    ],
  },
  EGG_COLLECTION: {
    label: "Egg collection",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Collection date", "date", true],
      ["batchId", "Layer batch", "batch", true],
      ["good", "Good eggs", "number", true],
      ["cracked", "Cracked eggs", "number", true],
      ["notes", "Additional notes", "textarea", false],
    ],
  },
  WEIGHT_RECORD: {
    label: "Weight record",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Measurement date", "date", true],
      ["batchId", "Broiler / turkey batch", "batch", true],
      ["sampleQuantity", "Birds sampled", "number", true],
      ["totalWeightKg", "Total sample weight (kg)", "decimal", true],
      ["notes", "Additional notes", "textarea", false],
    ],
  },
  FEED_USAGE: {
    label: "Feed usage",
    dateKey: "usageDate",
    fields: [
      ["eventDate", "Usage date", "date", true],
      ["batchId", "Batch / flock", "batch", true],
      ["feedTypeId", "Feed type", "feed", true],
      ["quantity", "Quantity used", "decimal", true],
      ["reason", "Notes", "textarea", false],
    ],
  },
  EXPENSE: {
    label: "Farm expense",
    dateKey: "occurredDate",
    fields: [
      ["eventDate", "Expense date", "date", true],
      ["batchId", "Batch (optional)", "batchOptional", false],
      ["description", "Description", "text", true],
      ["amountNaira", "Amount (₦)", "money", true],
      ["category", "Category", "category", true],
    ],
  },
  BIRD_SALE: {
    label: "Bird sale",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Sale date", "date", true],
      ["batchId", "Broiler / turkey batch", "batch", true],
      ["quantity", "Birds sold", "number", true],
      ["pricePerBirdNaira", "Price per bird (₦)", "money", true],
      ["customer", "Customer", "text", true],
    ],
  },
  EGG_SALE: {
    label: "Egg sale",
    dateKey: "recordDate",
    fields: [
      ["eventDate", "Sale date", "date", true],
      ["batchId", "Layer batch", "batch", true],
      ["crates", "Crates sold", "decimal", true],
      ["pricePerCrateNaira", "Price per crate (₦)", "money", true],
      ["customer", "Customer", "text", true],
    ],
  },
};

const editableStatuses = ["DRAFT", "CHANGES_REQUESTED", "BLOCKED"];

function makeId() {
  return globalThis.crypto?.randomUUID?.() || "report-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

function today() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function currentTime() {
  const date = new Date();
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}

function readLocalArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const reportHints = {
  DAILY_OPERATIONS: "End-of-day notes for a house",
  MORTALITY: "Birds that died",
  CULLING: "Birds removed on purpose",
  HEALTH_RECORD: "Signs of illness",
  DRUG_TREATMENT: "Medicine given",
  VACCINATION: "Vaccine given",
  EGG_COLLECTION: "Good and cracked eggs",
  WEIGHT_RECORD: "Bird weight sample",
  FEED_USAGE: "Feed taken from stock",
  EXPENSE: "Money spent on the farm",
  BIRD_SALE: "Birds sold",
  EGG_SALE: "Egg crates sold",
};

function emptyFields(type) {
  const values = {};
  for (const [key, , kind] of reportDefinitions[type].fields) {
    values[key] = kind === "date" ? today() : kind === "category" ? "OTHER" : "";
  }
  values.eventTime = currentTime();
  values.lateReason = "";
  return values;
}

function moneyPayloadKey(key) {
  if (key === "costNaira") return "costMinor";
  if (key === "pricePerBirdNaira") return "pricePerBirdMinor";
  if (key === "pricePerCrateNaira") return "pricePerCrateMinor";
  return "amountMinor";
}

function toPayload(type, values, references) {
  const definition = reportDefinitions[type];
  const payload = {};
  for (const [key, , kind] of definition.fields) {
    const value = values[key] ?? "";
    if (value === "") continue;
    const target = key === "eventDate" ? definition.dateKey : key;
    if (kind === "number") payload[target] = Number.parseInt(value, 10);
    else if (kind === "decimal") payload[target] = Number(value);
    else if (kind === "money") payload[moneyPayloadKey(key)] = parseNairaToKobo(value);
    else if (kind === "batch" || kind === "batchOptional") payload.batchId = value;
    else payload[target] = value;
  }
  if (values.eventDate) payload.eventDate = values.eventDate;
  if (values.eventTime) payload.eventTime = values.eventTime;
  if (values.lateReason?.trim()) payload.lateReason = values.lateReason.trim();
  if (type === "FEED_USAGE") {
    const feed = references.feedTypes.find(item => item.id === values.feedTypeId);
    if (feed) payload.unit = feed.unit;
  }
  return payload;
}

function fromPayload(type, payload = {}) {
  const definition = reportDefinitions[type];
  if (!definition) return {};
  const values = emptyFields(type);
  for (const [key] of definition.fields) {
    let value = key === "eventDate" ? payload[definition.dateKey] : payload[key];
    if (key === "costNaira" || key === "pricePerBirdNaira" || key === "pricePerCrateNaira" || key === "amountNaira") {
      const minor = payload[moneyPayloadKey(key)];
      value = minor == null ? "" : (Number(minor) / 100).toFixed(2);
    }
    if (value != null) values[key] = String(value);
  }
  values.eventTime = payload.eventTime || currentTime();
  values.lateReason = payload.lateReason || "";
  return values;
}

function statusLabel(report) {
  return String(report.lifecycleStatus || report.status || "DRAFT").replaceAll("_", " ").toLowerCase()
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function reportPayload(report) {
  return report?.versions?.at(-1)?.payload || {};
}

function samePayload(left, right) {
  return JSON.stringify(left || {}) === JSON.stringify(right || {});
}

export default function MyReportsPage({ userId = "" }) {
  const storageKey = "pomas:report-submission-drafts:" + (userId || "local-user");
  const referencesStorageKey = "pomas:report-submission-references:" + (userId || "local-user");
  const [serverReports, setServerReports] = useState([]);
  const [references, setReferences] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(referencesStorageKey) || '{"batches":[],"feedTypes":[]}');
    } catch {
      return { batches: [], feedTypes: [] };
    }
  });
  const [localDrafts, setLocalDrafts] = useState(() => readLocalArray(storageKey));
  const [reportType, setReportType] = useState("MORTALITY");
  const [title, setTitle] = useState("");
  const [fields, setFields] = useState(() => emptyFields("MORTALITY"));
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState("");
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [backendAvailable, setBackendAvailable] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [formDirty, setFormDirty] = useState(false);

  const selectedDefinition = reportDefinitions[reportType];
  // The backend decides which report types this account may submit. Cached or older backends that do
  // not send the list fall back to every known definition; the backend still rejects anything it does
  // not offer, so this list is presentation only.
  const availableTypes = useMemo(() => {
    // An omitted list means an older backend and keeps the legacy presentation fallback.
    // An explicit empty list means this account has no permitted report types.
    return Array.isArray(references.reportTypes)
      ? references.reportTypes.filter(type => reportDefinitions[type])
      : Object.keys(reportDefinitions);
  }, [references.reportTypes]);

  function chooseReportType(type) {
    setReportType(type);
    setFields(emptyFields(type));
    setEditing(null);
    setSelected(null);
    setTitle("");
    setFormDirty(false);
    setComposerOpen(true);
  }

  useEffect(() => {
    if (!editing && !selected && !availableTypes.includes(reportType)) {
      const nextType = availableTypes[0] || "";
      setReportType(nextType);
      setFields(nextType ? emptyFields(nextType) : {});
    }
  }, [availableTypes, editing, selected, reportType]);
  const allReports = useMemo(() => {
    const knownServerIds = new Set(serverReports.map(report => report.id));
    const localOnly = localDrafts
      .filter(item => !item.serverId || !knownServerIds.has(item.serverId))
      .map(item => ({
        ...item,
        localOnly: true,
        syncedPreviously: Boolean(item.serverId),
        status: item.posted ? "SUBMITTED" : item.submissionPending ? "SUBMISSION_PENDING" : "LOCAL_DRAFT",
      }));
    const serverItems = serverReports.map(report => ({
      ...report,
      localCopy: localDrafts.find(item => item.serverId === report.id) || null,
    }));
    return [...localOnly, ...serverItems]
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
  }, [localDrafts, serverReports]);

  function persistLocal(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setLocalDrafts(next);
      return true;
    } catch {
      setError("Pomas could not store this draft on the device. Free up local storage before continuing.");
      return false;
    }
  }

  const reconcilePendingDrafts = useCallback(serverRows => {
    const stored = readLocalArray(storageKey);
    const serverById = new Map(serverRows.map(report => [report.id, report]));
    const confirmedIds = new Set(stored.filter(draft => {
      if (!draft.submissionPending || !draft.serverId) return false;
      const report = serverById.get(draft.serverId);
      return report
        && report.submittedVersion != null
        && report.submitOperationKey === draft.submitIdempotencyKey;
    }).map(draft => draft.id));
    if (confirmedIds.size === 0) return;

    const posted = stored.map(draft => confirmedIds.has(draft.id)
      ? { ...draft, posted: true, submissionPending: false }
      : draft);
    try {
      localStorage.setItem(storageKey, JSON.stringify(posted));
      setLocalDrafts(posted);
    } catch {
      // Keep the in-memory posted guard even if storage is temporarily unavailable.
      // The persisted pending key remains safe to reconcile after the next restart.
      setLocalDrafts(posted);
      return;
    }

    const cleaned = posted.filter(draft => !confirmedIds.has(draft.id));
    try {
      localStorage.setItem(storageKey, JSON.stringify(cleaned));
      setLocalDrafts(cleaned);
    } catch {
      setLocalDrafts(posted);
      setNotice("A submitted report was confirmed after reconnecting. Its local copy is marked as submitted and can be discarded safely.");
    }
  }, [storageKey]);

  const persistReferences = useCallback(next => {
    setReferences(next);
    try { localStorage.setItem(referencesStorageKey, JSON.stringify(next)); } catch { /* cached references are optional */ }
  }, [referencesStorageKey]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    const [reportsResult, referencesResult] = await Promise.allSettled([
      reportSubmissionApi.mine(), reportSubmissionApi.references(),
    ]);
    if (reportsResult.status === "fulfilled") {
      setBackendAvailable(true);
      setServerReports(reportsResult.value);
      reconcilePendingDrafts(reportsResult.value);
    } else {
      setBackendAvailable(false);
      setError(reportsResult.reason?.message || "Could not load your server submissions.");
    }
    if (referencesResult.status === "fulfilled") persistReferences(referencesResult.value);
    else {
      setNotice("Farm lists could not be refreshed. Cached batch and feed references remain available.");
    }
    setLoading(false);
  }, [persistReferences, reconcilePendingDrafts]);

  useEffect(() => { refresh(); }, [refresh]);

  function resetForm() {
    setComposerOpen(false);
    setFormDirty(false);
    setEditing(null);
    setReportType("MORTALITY");
    setTitle("");
    setFields(emptyFields("MORTALITY"));
    setNotice("");
    setEvidenceFile(null);
    setAttachments([]);
  }

  function buildDraft() {
    return {
      id: editing?.id || makeId(),
      serverId: editing?.serverId || null,
      idempotencyKey: editing?.idempotencyKey || makeId(),
      submitIdempotencyKey: editing?.submitIdempotencyKey || makeId(),
      submissionPending: Boolean(editing?.submissionPending),
      posted: Boolean(editing?.posted),
      reportType,
      title: title.trim(),
      fields: { ...fields },
      updatedAt: new Date().toISOString(),
      basePayload: editing?.basePayload || null,
      baseVersion: editing?.baseVersion || null,
    };
  }

  function saveLocalCopy() {
    const draft = buildDraft();
    const next = [...localDrafts.filter(item => item.id !== draft.id), draft];
    if (!persistLocal(next)) return null;
    setEditing(draft);
    return draft;
  }

  function openLocalDraft(draft) {
    if (draft.posted) {
      setError("This report was already submitted. Discarding this local recovery copy will not delete the server submission.");
      return;
    }
    setEditing(draft);
    setReportType(draft.reportType);
    setTitle(draft.title || "");
    setFields({ ...emptyFields(draft.reportType), ...draft.fields });
    setSelected(null);
    setError("");
    setNotice("Local draft reopened. It remains on this device until you explicitly sync or submit it.");
    setFormDirty(false);
    setComposerOpen(true);
  }

  async function syncDraft(draft) {
    const payload = toPayload(draft.reportType, draft.fields, references);
    const request = { reportType: draft.reportType, title: draft.title, payload };
    if (!request.title) throw new Error("Enter a report title before saving to the farm computer.");
    let detail;
    if (draft.serverId) {
      detail = await reportSubmissionApi.get(draft.serverId);
      const status = detail.lifecycleStatus || detail.status;
      if (!editableStatuses.includes(status)) {
        throw new Error("This report is no longer an editable draft. Your local copy has been kept.");
      }
      if (!samePayload(reportPayload(detail), payload)
          || detail.title !== request.title || detail.reportType !== request.reportType) {
        detail = await reportSubmissionApi.save(draft.serverId, request);
      }
    } else {
      detail = await reportSubmissionApi.create(request, draft.idempotencyKey);
    }
    const synced = {
      ...draft,
      serverId: detail.id,
      basePayload: payload,
      baseVersion: detail.currentVersion,
      updatedAt: new Date().toISOString(),
    };
    const next = [...localDrafts.filter(item => item.id !== synced.id), synced];
    if (!persistLocal(next)) throw new Error("The server draft was saved, but its local recovery copy could not be updated. Do not submit until local storage is available.");
    setEditing(synced);
    return detail;
  }

  async function saveDraft() {
    setSaving(true);
    setError("");
    setNotice("");
    const local = saveLocalCopy();
    if (!local) {
      setSaving(false);
      return;
    }
    if (backendAvailable !== true) {
      setNotice("Draft saved on this device. Server sync will be available when the farm computer reconnects.");
      setFormDirty(false);
      setComposerOpen(false);
      setSaving(false);
      return;
    }
    try {
      const detail = await syncDraft(local);
      setSelected(detail);
      setAttachments(await reportAttachmentApi.list(detail.id));
      await refresh();
      setNotice("Draft saved on this device and to the farm computer. It has not been submitted.");
      setFormDirty(false);
      setComposerOpen(false);
    } catch (err) {
      setNotice("Draft saved on this device. Server sync is pending; reconnect and use Save draft or Submit for review.");
      setError(err.message || "The local draft could not be synced.");
    } finally {
      setSaving(false);
    }
  }

  async function openServerReport(report) {
    setError("");
    try {
      const detail = await reportSubmissionApi.get(report.id);
      setSelected(detail);
      setAttachments(await reportAttachmentApi.list(report.id));
      const status = detail.lifecycleStatus || detail.status;
      if (editableStatuses.includes(status)) {
        const shadow = localDrafts.find(item => item.serverId === detail.id);
        const latestPayload = reportPayload(detail);
        const draft = shadow || {
          id: "server-" + detail.id,
          serverId: detail.id,
          idempotencyKey: makeId(),
          reportType: detail.reportType,
          title: detail.title,
          fields: fromPayload(detail.reportType, latestPayload),
          basePayload: latestPayload,
          baseVersion: detail.currentVersion,
        };
        setEditing(draft);
        setReportType(draft.reportType);
        setTitle(draft.title);
        setFields({ ...emptyFields(draft.reportType), ...draft.fields });
        setFormDirty(false);
        setComposerOpen(true);
        setNotice("Draft opened. Save draft records a new version on the farm computer; submitted versions stay unchanged.");
      } else {
        setEditing(null);
      }
    } catch (err) {
      setError(err.message || "Could not open this report.");
    }
  }

  async function finishSubmittedReport(draft, submitted) {
    const current = readLocalArray(storageKey);
    const postedDraft = {
      ...draft,
      serverId: submitted.id,
      posted: true,
      submissionPending: false,
      submittedVersion: submitted.submittedVersion,
      updatedAt: new Date().toISOString(),
    };
    const marked = [...current.filter(item => item.id !== draft.id), postedDraft];
    const postedStateSaved = persistLocal(marked);

    setSelected(submitted);
    resetForm();
    if (postedStateSaved) {
      const cleanupSucceeded = persistLocal(readLocalArray(storageKey).filter(item => item.id !== draft.id));
      if (!cleanupSucceeded) {
        setNotice("Report submitted successfully. Its local recovery copy is marked as submitted and cannot be submitted again. Use Discard local copy to clean it up.");
      }
    } else {
      setNotice("Report submitted successfully. The local recovery marker could not be updated, so the existing pending marker was kept. Do not submit this report again.");
    }

    try {
      setAttachments(await reportAttachmentApi.list(submitted.id));
    } catch {
      setNotice("Report submitted successfully. Evidence details could not refresh while the host was unavailable; the submitted report remains saved.");
    }
    await refresh();
    setNotice(currentNotice => currentNotice || "Report submitted. The submitted version is locked for review.");
  }

  async function submitReport(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const local = saveLocalCopy();
    if (!local) {
      setSaving(false);
      return;
    }
    if (local.posted) {
      setError("This report is already submitted and cannot be submitted again.");
      setSaving(false);
      return;
    }
    try {
      if (local.serverId) {
        const current = await reportSubmissionApi.get(local.serverId);
        const currentStatus = current.lifecycleStatus || current.status;
        if (!editableStatuses.includes(currentStatus)) {
          if (current.submitOperationKey === local.submitIdempotencyKey) {
            await finishSubmittedReport(local, current);
            return;
          }
          setSelected(current);
          throw new Error("This report has already moved out of draft under a different submission attempt. Your local copy has been kept.");
        }
      }

      const detail = await syncDraft(local);
      const status = detail.lifecycleStatus || detail.status;
      if (!editableStatuses.includes(status)) {
        if (detail.submitOperationKey === local.submitIdempotencyKey) {
          await finishSubmittedReport({ ...local, serverId: detail.id }, detail);
          return;
        }
        setSelected(detail);
        throw new Error("This report has already been submitted under a different operation key. Your local copy has been kept.");
      }

      const pending = { ...local, serverId: detail.id, baseVersion: detail.currentVersion, submissionPending: true };
      const currentDrafts = readLocalArray(storageKey);
      if (!persistLocal([...currentDrafts.filter(item => item.id !== pending.id), pending])) {
        throw new Error("The submission safety marker could not be saved on this device. The report was not submitted.");
      }
      setEditing(pending);
      const submitted = await reportSubmissionApi.submit(detail.id, local.submitIdempotencyKey);
      await finishSubmittedReport(pending, submitted);
    } catch (err) {
      const pending = readLocalArray(storageKey).find(item => item.id === local.id);
      if (pending?.submissionPending) {
        setNotice("The host connection was interrupted and the submission result is not confirmed. Your draft and its original retry key are safe on this device. Reconnect and submit again to reconcile; the server will not create a second submission.");
      } else {
        setNotice("Your latest draft is saved on this device. It has not been submitted.");
      }
      setError(err.message || "The report could not be submitted. Your local recovery copy has been kept.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadEvidence() {
    if (!evidenceFile) {
      setError("Choose a file before uploading evidence.");
      return;
    }
    if (backendAvailable !== true) {
      setError("Evidence uploads require a connection to the farm computer. Keep the original file until upload is confirmed.");
      return;
    }
    if (selected && !editableStatuses.includes(selected.lifecycleStatus || selected.status)) {
      setError("Evidence can only be attached while editing a draft or a report returned for changes. Submitted versions are locked.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const local = saveLocalCopy();
      if (!local) throw new Error("The report draft could not be saved on this device.");
      const detail = await syncDraft(local);
      await reportAttachmentApi.upload(detail.id, evidenceFile);
      const [updated, rows] = await Promise.all([
        reportSubmissionApi.get(detail.id),
        reportAttachmentApi.list(detail.id),
      ]);
      setSelected(updated);
      setAttachments(rows);
      setEvidenceFile(null);
      setNotice("Evidence uploaded and linked to the current immutable report version. Keep the original file until you have verified the attachment.");
      await refresh();
    } catch (err) {
      setError(err.message || "Evidence could not be uploaded. The report draft remains available.");
    } finally {
      setSaving(false);
    }
  }

  async function downloadEvidence(attachment) {
    try {
      const blob = await reportAttachmentApi.download(selected.id, attachment.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "Evidence download failed.");
    }
  }

  async function postComment(event) {
    event.preventDefault();
    if (!selected?.id || !comment.trim()) return;
    setSaving(true);
    setError("");
    try {
      const updated = await reportSubmissionApi.comment(selected.id, comment.trim());
      setSelected(updated);
      setComment("");
      await refresh();
    } catch (err) {
      setError(err.message || "Comment could not be sent.");
    } finally {
      setSaving(false);
    }
  }

  function removeLocalDraft(id) {
    if (!window.confirm("Discard this local recovery copy from this device? A server-side draft or submitted report is not deleted.")) return;
    persistLocal(localDrafts.filter(item => item.id !== id));
    if (editing?.id === id) resetForm();
  }

  function renderField([key, label, kind, required]) {
    if (kind === "batch" || kind === "batchOptional") {
      const allowedTypes = reportType === "EGG_COLLECTION" || reportType === "EGG_SALE"
        ? ["LAYER"] : reportType === "WEIGHT_RECORD" || reportType === "BIRD_SALE"
          ? ["BROILER", "TURKEY"] : null;
      const options = references.batches.filter(batch => !allowedTypes || allowedTypes.includes(batch.type));
      return <label className={kind === "batch" ? "placeholder-field-label" : ""} key={key}>{label}
        <select value={fields[key] || ""} onChange={event => { setFields(current => ({ ...current, [key]: event.target.value })); setFormDirty(true); }} required={required}>
          <option value="">{kind === "batchOptional" ? "Farm-wide / no batch" : `Select an active batch${required ? " (required)" : ""}`}</option>
          {options.map(batch => <option key={batch.id} value={batch.id}>{batch.code} · {batch.type}</option>)}
        </select>
      </label>;
    }
    if (kind === "feed") {
      const selectedBatch = references.batches.find(item => item.id === fields.batchId);
      const options = references.feedTypes.filter(feed => !selectedBatch || feed.applicableTypes?.includes(selectedBatch.type));
      return <label className="placeholder-field-label" key={key}>{label}
        <select value={fields[key] || ""} onChange={event => { setFields(current => ({ ...current, [key]: event.target.value })); setFormDirty(true); }} required={required}>
          <option value="">Select an active feed type{required ? " (required)" : ""}</option>
          {options.map(feed => <option key={feed.id} value={feed.id}>{feed.name} · {feed.unit}</option>)}
        </select>
      </label>;
    }
    if (kind === "category") {
      return <label key={key}>{label}
        <select value={fields[key] || "OTHER"} onChange={event => setFields(current => ({ ...current, [key]: event.target.value }))} required={required}>
          <option value="FEED">Feed</option><option value="DRUGS">Drugs</option><option value="OTHER">Other</option>
        </select>
      </label>;
    }
    const minimum = kind === "number"
      ? (reportType === "EGG_COLLECTION" && ["good", "cracked"].includes(key) ? "0" : "1")
      : kind === "decimal" || kind === "money" ? "0.01" : undefined;
    return <label className={[!["date", "time", "datetime-local", "file"].includes(kind) ? "placeholder-field-label" : "", kind === "textarea" ? "field-span-2" : ""].filter(Boolean).join(" ")} key={key}>{label}
      {kind === "textarea"
        ? <textarea placeholder={label + (required ? " (required)" : "")} value={fields[key] || ""} onChange={event => setFields(current => ({ ...current, [key]: event.target.value }))} rows={3} required={required} />
        : <input placeholder={["date", "time", "datetime-local"].includes(kind) ? undefined : label + (required ? " (required)" : "")} type={kind === "money" ? "number" : kind} step={kind === "decimal" || kind === "money" ? "0.01" : "1"} min={minimum} value={fields[key] || ""} onChange={event => setFields(current => ({ ...current, [key]: event.target.value }))} required={required} />}
    </label>;
  }

  return (
    <div className="my-reports-page">
      <section className="card full">
        <div className="section-head">
          <div><p className="eyebrow">WORKER WORKSPACE</p><h2>My submissions</h2><p className="muted">Create and submit reports from this phone while connected to the farm computer on the same trusted Wi-Fi. Drafts stay recoverable on this device; submitted reports enter Manager Review and do not update official farm records.</p></div>
          <button type="button" className="secondary-button" onClick={refresh} disabled={loading || saving}>Refresh</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}
        <div className="report-submission-layout">
          <section className="report-composer">
            <div className="section-head"><div><h3>New report</h3><p className="muted">Choose a report type to open its form.</p></div></div>
            {availableTypes.length > 0
              ? <div className="report-type-picker" role="group" aria-label="Choose a report to submit">
                {availableTypes.map(type => (
                  <button type="button" key={type} className={type === reportType ? "report-type-card active" : "report-type-card"} aria-pressed={type === reportType} onClick={() => chooseReportType(type)}>
                    <strong>{reportDefinitions[type].label}</strong>
                    <span>{reportHints[type]}</span>
                  </button>
                ))}
              </div>
              : <p className="muted" role="status">No report types are currently enabled for your account. Contact a farm administrator.</p>}
          </section>
          <section className="report-list">
            <div className="section-head"><h3>Submission history</h3><span className="muted">{allReports.length} reports</span></div>
            {loading ? <p className="muted">Loading your reports…</p> : allReports.length === 0
              ? <p className="muted">No reports yet. Local drafts and submitted reports will appear here.</p>
              : <div className="report-submission-list">
                {allReports.map(report => (
                  <article className="report-submission-item" key={report.id}>
                    <div className="report-submission-item-heading">
                      <strong>{report.title || "Untitled draft"}</strong>
                      <span className={report.localOnly ? "status-pill status-local" : "status-pill"}>{report.localOnly ? (report.posted ? "Submitted · cleanup pending" : report.submissionPending ? "Submission outcome unknown" : report.syncedPreviously ? "Offline recovery copy" : "Local draft") : statusLabel(report)}</span>
                    </div>
                    <p className="muted">{reportDefinitions[report.reportType]?.label || report.reportType} · {report.updatedAt || report.createdAt || "Not saved"}</p>
                    {report.localCopy && <p className="muted">{report.localCopy.posted
                      ? "This local recovery copy is confirmed submitted. Discarding it will not delete the server report."
                      : "A local recovery copy is available on this device."}</p>}
                    <div className="inline-form">
                      {report.localOnly
                        ? !report.posted && <button type="button" className="secondary-button" onClick={() => openLocalDraft(report)}>Open / reconcile</button>
                        : <button type="button" className="secondary-button" onClick={() => openServerReport(report)}>View</button>}
                      {report.localOnly && (report.posted || !report.submissionPending) && <button type="button" className="text-button" onClick={() => removeLocalDraft(report.id)}>Discard local copy</button>}
                      {report.localCopy?.posted && <button type="button" className="text-button" onClick={() => removeLocalDraft(report.localCopy.id)}>Discard local copy</button>}
                    </div>
                  </article>
                ))}
              </div>}
          </section>
        </div>
        {composerOpen && selectedDefinition && <Modal
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          onDiscard={() => { setTitle(""); setFields(emptyFields(reportType)); setEvidenceFile(null); setEditing(null); setFormDirty(false); }}
          title={`${editing ? "Edit" : "New"} ${selectedDefinition?.label || "report"}`}
          description="Complete the report, then save it as a draft or submit it for Manager Review."
          size="large"
          loading={saving}
          isDirty={formDirty}
        >
          <div className="report-composer">
            <form className="placeholder-form" onSubmit={submitReport}>
              <div className="form-grid">
                <label className="placeholder-field-label">Report title
                  <input value={title} onChange={event => { setTitle(event.target.value); setFormDirty(true); }} maxLength={160} required placeholder="Report title (required)" />
                </label>
                {selectedDefinition.fields.map(renderField)}
                <label>Time of event
                  <input type="time" value={fields.eventTime || ""} onChange={event => { setFields(current => ({ ...current, eventTime: event.target.value })); setFormDirty(true); }} required />
                </label>
                <label className="field-span-2 placeholder-field-label">Reason for late report (if more than 24 hours)
                  <textarea placeholder="Reason for late report (optional)" rows={2} value={fields.lateReason || ""} onChange={event => { setFields(current => ({ ...current, lateReason: event.target.value })); setFormDirty(true); }} maxLength={1000} />
                </label>
              </div>
              <p className="muted report-draft-hint">Save draft stores a recovery copy on this device and syncs a server draft when connected. It never updates official farm ledgers or submits the report.</p>
              <div className="report-evidence-upload">
                <label htmlFor="report-evidence-file">Supporting evidence</label>
                <input
                  id="report-evidence-file"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,.txt,image/jpeg,image/png,application/pdf,text/plain"
                  disabled={saving || backendAvailable !== true || Boolean(selected && !editableStatuses.includes(selected.lifecycleStatus || selected.status))}
                  onChange={event => { setEvidenceFile(event.target.files?.[0] || null); setFormDirty(true); }}
                />
                <p className="muted">JPEG, PNG, PDF or UTF-8 text. Maximum 5 MB per file and 10 files per report version. Evidence is uploaded to the farm database, not kept in an offline draft.</p>
                {evidenceFile && <p className="muted">Selected: {evidenceFile.name} · {Math.ceil(evidenceFile.size / 1024)} KB</p>}
                <button type="button" className="secondary-button" onClick={uploadEvidence} disabled={saving || !evidenceFile || backendAvailable !== true || Boolean(selected && !editableStatuses.includes(selected.lifecycleStatus || selected.status))}>
                  {saving ? "Uploading…" : "Upload evidence"}
                </button>
              </div>
              <div className="inline-form">
                <button type="button" className="secondary-button" onClick={saveDraft} disabled={saving || Boolean(editing?.submissionPending || editing?.posted)}>{saving ? "Saving…" : "Save draft"}</button>
                <button type="submit" disabled={saving || Boolean(editing?.posted)}>{saving ? "Working…" : editing?.submissionPending ? "Retry / check submission" : "Submit for review"}</button>
              </div>
            </form>
          </div>
        </Modal>}
        {selected && <section className="report-detail">
          <div className="section-head"><div><p className="eyebrow">REPORT DETAIL</p><h3>{selected.title}</h3><p className="muted">Reference {selected.id} · {statusLabel(selected)} · submitted version {selected.submittedVersion || "Not submitted"} · current version {selected.currentVersion}</p></div><button type="button" className="text-button" onClick={() => setSelected(null)}>Close</button></div>
          <div className="report-history">
            <section className="report-evidence">
              <h4>Evidence attachments</h4>
              {attachments.length === 0
                ? <p className="muted">No evidence is attached to the selected version.</p>
                : attachments.map(attachment => <article key={attachment.id}>
                  <strong>{attachment.fileName}</strong>
                  <span>{Math.ceil(attachment.fileSize / 1024)} KB · {attachment.mimeType} · SHA-256 {attachment.sha256}</span>
                  <button type="button" className="secondary-button" onClick={() => downloadEvidence(attachment)}>Download evidence</button>
                </article>)}
            </section>
            {(selected.links || []).length > 0 && <><h4>Official farm records</h4>{selected.links.map(link => <div key={link.id}><strong>{link.recordType.replaceAll("_", " ")}</strong><span>{link.recordId}</span></div>)}</>}
            {(selected.checks || []).length > 0 && <section className="report-checks">
              <h4>Submission checks</h4>
              {selected.checks.map(check => <article key={check.id}>
                <span className={`status-pill status-${String(check.outcome || "").toLowerCase()}`}>{String(check.outcome || "").replaceAll("_", " ")}</span>
                <strong>{String(check.code || "").replaceAll("_", " ")}</strong>
                <p>{check.explanation}</p>
              </article>)}
            </section>}
            {(selected.decisions || []).length > 0 && <section className="report-decisions">
              <h4>Manager decisions and feedback</h4>
              {selected.decisions.map(item => <article key={item.id}>
                <strong>{String(item.decision || "").replaceAll("_", " ")}</strong>
                {item.reason && <p>{item.reason}</p>}
                <small>{item.managerName || "Manager"} · version {item.version} · {item.createdAt}</small>
              </article>)}
            </section>}
            <h4>Version history</h4>
            {(selected.versions || []).map(version => (
              <details key={version.version}>
                <summary><strong>Version {version.version}</strong> · {version.title} <small>{version.createdAt}</small></summary>
                <pre>{JSON.stringify(version.payload || {}, null, 2)}</pre>
              </details>
            ))}
            <h4>Activity history</h4>
            {(selected.history || []).map(item => <div key={item.id}><strong>{String(item.event || "").replaceAll("_", " ")}</strong><span>{item.occurredAt}</span></div>)}
          </div>
          {(selected.comments || []).length > 0 && <div className="report-comments"><h4>Discussion</h4>{selected.comments.map(item => <article key={item.id}><strong>{item.authorName || "Farm user"}</strong><p>{item.body}</p><small>{item.createdAt}</small></article>)}</div>}
          {["SUBMITTED", "PENDING_REVIEW", "CHANGES_REQUESTED", "BLOCKED", "FLAGGED"].includes(selected.lifecycleStatus || selected.status) && <form className="report-comment-form placeholder-form" onSubmit={postComment}>
            <label className="placeholder-field-label" htmlFor="report-comment">Add a comment</label>
            <textarea id="report-comment" placeholder="Write a comment" rows={2} value={comment} onChange={event => setComment(event.target.value)} maxLength={4000} />
            <button type="submit" disabled={saving || !comment.trim()}>Send comment</button>
          </form>}
        </section>}
      </section>
    </div>
  );
}
