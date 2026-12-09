import { useState } from "react";

function stripGrouping(value) {
  return String(value ?? "").replaceAll(",", "");
}

export function formatGroupedNumber(value) {
  const raw = stripGrouping(value);
  if (!raw || raw === "-" || raw === "." || raw === "-.") return raw;
  const match = raw.match(/^(-?)(\d*)(\.\d*)?$/);
  if (!match) return raw;
  const [, sign, integer, fraction = ""] = match;
  return sign + integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + fraction;
}

export default function NumericInput({ value, defaultValue, onChange, onFocus, onBlur, inputMode, step, name, disabled, ...props }) {
  const [focused, setFocused] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");
  const controlled = value !== undefined;
  const currentValue = controlled ? value : internalValue;
  const displayValue = focused ? stripGrouping(currentValue) : formatGroupedNumber(currentValue);
  const resolvedInputMode = inputMode || "decimal";

  return <>
    {name && <input type="hidden" name={name} value={stripGrouping(currentValue)} disabled={disabled} />}
    <input
    {...props}
    disabled={disabled}
    type="text"
    inputMode={resolvedInputMode}
    step={step ?? 1}
    data-numeric-input="true"
    data-form-field-name={name}
    value={displayValue}
    onFocus={event => { setFocused(true); onFocus?.(event); }}
    onChange={event => {
      const raw = stripGrouping(event.target.value);
      event.target.value = raw;
      if (!controlled) setInternalValue(raw);
      onChange?.(event);
    }}
    onBlur={event => { setFocused(false); onBlur?.(event); }}
    />
  </>;
}
