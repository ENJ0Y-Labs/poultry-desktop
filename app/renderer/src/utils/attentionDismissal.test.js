import { afterEach, describe, expect, it } from "vitest";
import { attentionDismissalId, attentionDismissalStorageKey, loadDismissedAttention, saveDismissedAttention } from "./attentionDismissal.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

describe("attention dismissal preferences", () => {
  it("creates stable identities for the same alert and distinct identities for changed alert instances", () => {
    const alert = { type: "LOW_INVENTORY", itemId: "item-1", detectedOn: "2026-11-29", title: "Low inventory", message: "Stock is low." };
    expect(attentionDismissalId(alert)).toBe(attentionDismissalId({ ...alert }));
    expect(attentionDismissalId(alert)).not.toBe(attentionDismissalId({ ...alert, detectedOn: "2026-11-30" }));
    expect(attentionDismissalId(alert)).not.toBe(attentionDismissalId({ ...alert, itemId: "item-2" }));
  });

  it("stores and restores dismissed alerts independently for each farm", () => {
    const storage = memoryStorage();
    const id = attentionDismissalId({ type: "HIGH_MORTALITY", batchId: "batch-1", date: "2026-11-29" });
    saveDismissedAttention("farm-1", new Set([id]), storage);
    expect(loadDismissedAttention("farm-1", storage)).toEqual(new Set([id]));
    expect(loadDismissedAttention("farm-2", storage)).toEqual(new Set());
    expect(attentionDismissalStorageKey("farm-1")).not.toBe(attentionDismissalStorageKey("farm-2"));
  });

  it("ignores malformed storage and does not throw when storage writes fail", () => {
    const brokenRead = { getItem: () => "not-json" };
    expect(loadDismissedAttention("farm-1", brokenRead)).toEqual(new Set());
    const brokenWrite = { setItem: () => { throw new Error("storage disabled"); } };
    expect(() => saveDismissedAttention("farm-1", new Set(["alert"]), brokenWrite)).not.toThrow();
  });
});
