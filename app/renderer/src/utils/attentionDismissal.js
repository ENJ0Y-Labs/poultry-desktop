const STORAGE_PREFIX = "pomas:dismissed-attention:";

export function attentionDismissalId(alert) {
  if (!alert || typeof alert !== "object") return "";
  return JSON.stringify([
    alert.type || "",
    alert.batchId || "",
    alert.feedTypeId || "",
    alert.itemId || "",
    alert.detectedOn || alert.detectedAt || alert.detectedDate || alert.date || "",
    alert.metric || "",
    alert.title || "",
    alert.message || "",
  ]);
}

export function attentionDismissalStorageKey(farmId) {
  return STORAGE_PREFIX + encodeURIComponent(String(farmId || "unassigned"));
}

export function loadDismissedAttention(farmId, storage) {
  try {
    const targetStorage = storage ?? globalThis.localStorage;
    const value = JSON.parse(targetStorage?.getItem(attentionDismissalStorageKey(farmId)) || "[]");
    return new Set(Array.isArray(value) ? value.filter(item => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveDismissedAttention(farmId, dismissed, storage) {
  try {
    const targetStorage = storage ?? globalThis.localStorage;
    targetStorage?.setItem(attentionDismissalStorageKey(farmId), JSON.stringify([...dismissed]));
  } catch {
    // Dismissal remains effective in component state for this session.
  }
}
