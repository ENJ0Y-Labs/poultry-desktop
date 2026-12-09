/* eslint-disable no-unused-vars -- JSX component references are used by the renderer. */
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NumericInput, { formatGroupedNumber } from "./NumericInput.jsx";

describe("formatGroupedNumber", () => {
  it.each([["1234", "1,234"], ["1234567.125", "1,234,567.125"], ["-1234567.5", "-1,234,567.5"], ["", ""], ["12.", "12."]])(
    "formats %s as %s without rounding", (value, expected) => expect(formatGroupedNumber(value)).toBe(expected)
  );
});

function ControlledInput({ onChange = vi.fn() }) {
  const [value, setValue] = useState("1234567.125");
  return <NumericInput aria-label="Quantity" value={value} onChange={event => { onChange(event); setValue(event.target.value); }} />;
}

describe("NumericInput", () => {
  it("groups idle values and shows raw values while focused", () => {
    render(<ControlledInput />);
    const input = screen.getByLabelText("Quantity");
    expect(input).toHaveValue("1,234,567.125");
    fireEvent.focus(input);
    expect(input).toHaveValue("1234567.125");
  });

  it("emits an ungrouped value", () => {
    const onChange = vi.fn();
    render(<ControlledInput onChange={onChange} />);
    const input = screen.getByLabelText("Quantity");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "2,345,678.5" } });
    expect(onChange.mock.calls[onChange.mock.calls.length - 1][0].target.value).toBe("2345678.5");
  });

  it("keeps native form submission values ungrouped", () => {
    render(<form aria-label="Entry"><NumericInput aria-label="Quantity" name="quantity" defaultValue="12345.25" /></form>);
    const form = screen.getByRole("form", { name: "Entry" });
    expect(new FormData(form).get("quantity")).toBe("12345.25");
  });

  it("supports uncontrolled defaultValue inputs", () => {
    render(<NumericInput aria-label="Weight" defaultValue="12345.25" />);
    const input = screen.getByLabelText("Weight");
    expect(input).toHaveValue("12,345.25");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "67890.125" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("67,890.125");
  });
});
