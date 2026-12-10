import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "./ValidatedForm.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import FormField from "./FormField.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "./NumericInput.jsx";

describe("ValidatedForm", () => {
  it("uses placeholders and select prompts while retaining accessible field names", () => {
    render(<ValidatedForm onSubmit={vi.fn()}>
      <label>Farm name<input name="farmName" required /></label>
      <label>Batch<select name="batch" required value="" onChange={vi.fn()}><option value=""> </option><option value="batch-1">Batch 1</option></select></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    const farmName = screen.getByLabelText("Farm name");
    const batch = screen.getByLabelText("Batch");
    expect(farmName.placeholder).toBe("Farm name (required)");
    expect(farmName.closest("label").classList.contains("placeholder-field-label")).toBe(true);
    expect(batch.querySelectorAll('option[value=""]')).toHaveLength(1);
    expect(batch.querySelector('option[value=""]').textContent).toBe("Batch (required)");
    expect(batch.value).toBe("");
  });

  it("uses the field name as the placeholder for shared numeric inputs", () => {
    render(<ValidatedForm onSubmit={vi.fn()}>
      <label>Quantity<NumericInput name="quantity" required value="" onChange={vi.fn()} /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    const quantity = document.querySelector('[data-numeric-input="true"]');
    expect(quantity).not.toBeNull();
    expect(quantity.placeholder).toBe("Quantity (required)");
    expect(quantity.getAttribute("aria-label")).toBe("Quantity");
    expect(quantity.closest("label").classList.contains("placeholder-field-label")).toBe(true);
  });

  it("keeps example hints after the field name in placeholders", () => {
    render(<ValidatedForm onSubmit={vi.fn()}>
      <label>Feed reason (optional)<input placeholder="e.g. Morning feeding" /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    expect(screen.getByLabelText("Feed reason (optional)").placeholder).toBe("Feed reason (optional), e.g. Morning feeding");
  });

  it("shows a summary and inline required-field error while preserving entered values", async () => {
    const submit = vi.fn();
    render(<ValidatedForm onSubmit={submit}>
      <label>Batch<input name="batch" required defaultValue="" /></label>
      <label>Notes<input name="notes" defaultValue="keep these notes" /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form"));

    expect(await screen.findByText("Please correct the following fields:")).toBeTruthy();
    expect(document.getElementById("batch-error").textContent).toBe("Batch is required.");
    expect(screen.getByLabelText("Batch").required).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText("Batch"));
    expect(screen.getByLabelText("Notes").value).toBe("keep these notes");
    expect(submit).not.toHaveBeenCalled();
  });

  it("marks required controls in plain labels without duplicating FormField indicators", () => {
    render(<ValidatedForm onSubmit={vi.fn()}>
      <label>Farm name<input required name="farmName" /></label>
      <FormField label="Farm code" required><input required name="farmCode" /></FormField>
      <button type="submit">Save</button>
    </ValidatedForm>);

    expect(document.querySelectorAll(".required-indicator")).toHaveLength(0);
    expect(screen.getByLabelText("Farm name").required).toBe(true);
    const farmNameInput = screen.getByLabelText("Farm name");
    const farmCodeInput = document.querySelector('input[name="farmCode"]');
    const farmCodeField = farmCodeInput.closest(".form-field");
    expect(farmNameInput.placeholder).toBe("Farm name (required)");
    expect(farmCodeField).not.toBeNull();
    expect(farmCodeField.querySelector(".required-indicator")).toBeNull();
    expect(farmCodeInput.placeholder).toBe("Farm code (required)");
    expect(farmCodeField.querySelector("label").classList.contains("placeholder-field-label")).toBe(true);
  });

  it("summarizes multiple invalid fields before sending a request", () => {
    const submit = vi.fn();
    render(<ValidatedForm onSubmit={submit}>
      <label>Batch code<input required defaultValue="" /></label>
      <label>Placement date<input type="date" required /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    const placementDate = screen.getByLabelText("Placement date");
    expect(placementDate.closest("label").classList.contains("placeholder-field-label")).toBe(false);
    expect(placementDate.placeholder).toBe("");
    fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form"));
    expect(screen.getByRole("alert").querySelectorAll("li")).toHaveLength(2);
    expect(submit).not.toHaveBeenCalled();
  });

  it("supports the existing FormField wrapper and links its inline error", async () => {
    render(<ValidatedForm onSubmit={vi.fn()}>
      <FormField label="New category" required><input required defaultValue="" /></FormField>
      <button type="submit">Save</button>
    </ValidatedForm>);

    fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form"));
    expect(document.getElementById("new_category-error").textContent).toBe("New category is required.");
    expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toContain("new_category-error");
  });

  it("prevents another submit while the first request is pending", async () => {
    let finish;
    const submit = vi.fn(() => new Promise(resolve => { finish = resolve; }));
    render(<ValidatedForm onSubmit={submit}>
      <label>Farm name<input name="name" required defaultValue="Grantino" /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    const form = screen.getByRole("button", { name: "Save" }).closest("form");
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
    finish();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(false));
  });

  it("shows backend field errors beside the matching control", async () => {
    render(<ValidatedForm onSubmit={async () => {
      const form = document.querySelector("form");
      window.dispatchEvent(new CustomEvent("pomas:form-validation-error", {
        detail: { form, details: { fields: { quantity: "Must be a positive whole number." } } }
      }));
    }}>
      <label>Quantity<input name="quantity" defaultValue="2" /></label>
      <button type="submit">Save</button>
    </ValidatedForm>);

    fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form"));
    expect(document.getElementById("quantity-error").textContent).toBe("Must be a positive whole number.");
    expect(screen.getByLabelText("Quantity").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Quantity").value).toBe("2");
  });
});
