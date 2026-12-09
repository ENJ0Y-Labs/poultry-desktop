import { describe, expect, it } from "vitest";
import { mapBackendFieldErrors, normalizeFieldKey, validateForm } from "./formValidation.js";

function formWith(markup) {
  const form = document.createElement("form");
  form.innerHTML = markup;
  return form;
}

describe("form validation", () => {
  it("normalizes field keys for backend field matching", () => {
    expect(normalizeFieldKey("Price per crate (₦)")).toBe("price_per_crate");
  });

  it("reports required fields without discarding entered values", () => {
    const form = formWith('<label>Batch<select required><option value="">Choose</option><option value="b1">B1</option></select></label><label>Notes<input value="keep this"></label>');
    const errors = validateForm(form);
    expect(Object.values(errors)).toContain("Batch is required.");
    expect(form.querySelector("input").value).toBe("keep this");
  });

  it("rejects negative numeric values and values outside explicit bounds", () => {
    const form = formWith('<label>Quantity<input type="number" value="-2"></label><label>Bird count<input type="number" min="1" value="0"></label>');
    expect(Object.values(validateForm(form))).toEqual([
      "Quantity cannot be negative.",
      "Bird count must be at least 1."
    ]);
  });

  it("rejects malformed email and missing dates", () => {
    const form = formWith('<label>Email<input type="email" value="not-an-email"></label><label>Date<input type="date" required></label>');
    expect(Object.values(validateForm(form))).toHaveLength(2);
  });

  it("rejects dates outside the field's declared range", () => {
    const form = formWith('<label>Placement date<input type="date" min="2026-01-01" max="2026-12-31" value="2025-12-31"></label>');
    expect(Object.values(validateForm(form))).toContain("Placement date must be on or after 2026-01-01.");
  });

  it("validates naira text with the integer-kobo parser", () => {
    const invalid = formWith('<label>Amount (₦)<input value="12.345"></label>');
    expect(Object.values(validateForm(invalid))).toContain("Enter a valid naira amount with up to 2 decimal places.");
    const valid = formWith('<label>Amount (₦)<input value="1250.50"></label>');
    expect(validateForm(valid)).toEqual({});
  });

  it("maps backend validation details only to matching controls", () => {
    const form = formWith('<label>Record date<input type="date"></label><label>Phone<input name="phone"></label><label>Quantity<input name="quantity"></label>');
    expect(mapBackendFieldErrors({ fields: { recordDate: "Date is outside the allowed range.", phone: "Invalid phone", missing: "Not found" } }, form)).toEqual({ record_date: "Date is outside the allowed range.", phone: "Invalid phone" });
  });
});


describe("formatted numeric inputs", () => {
  it("validates grouped quantity and decimal values", () => {
    const form = formWith('<label>Bird count<input type="text" data-numeric-input="true" min="1" step="1" value="12,345"></label><label>Weight<input type="text" data-numeric-input="true" min="0.001" step="0.001" value="1,234.125"></label>');
    expect(validateForm(form)).toEqual({});
  });
  it("rejects grouped values outside numeric bounds", () => {
    const form = formWith('<label>Bird count<input type="text" data-numeric-input="true" min="1" max="1000" step="1" value="1,234"></label>');
    expect(Object.values(validateForm(form))).toEqual(["Bird count must be no more than 1000."]);
  });
  it("accepts grouped naira amounts after removing display separators", () => {
    const form = formWith('<label>Amount (₦)<input type="text" data-numeric-input="true" inputmode="decimal" value="1,250.50"></label>');
    expect(validateForm(form)).toEqual({});
  });
});


it("maps backend field errors to named formatted numeric controls", () => {
  const form = formWith('<label>Initial birds<input type="hidden" name="initialBirdCount"><input type="text" data-numeric-input="true" data-form-field-name="initialBirdCount" value="1,000"></label>');
  expect(mapBackendFieldErrors({ fields: { initialBirdCount: "Invalid count." } }, form))
    .toEqual({ initial_bird_count: "Invalid count." });
});
