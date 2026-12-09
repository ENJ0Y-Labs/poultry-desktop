import { normalizeFieldKey } from "../utils/formValidation.js";

/** Accessible field wrapper; validation remains in the owning form and API. */
export default function FormField({ id, label, children, hint, error, required = false, placeholderMode = false, className = "field" }) {
  const labelContent = <span>{label}{required && <span aria-hidden="true"> *</span>}</span>;
  return (
    <div className={`form-field ${className}`.trim()}>
      {id ? <><label className={placeholderMode ? "placeholder-field-label" : undefined} htmlFor={id}>{labelContent}</label>{children}</> : <label className={["form-field-label", placeholderMode ? "placeholder-field-label" : ""].filter(Boolean).join(" ")}>{labelContent}{children}</label>}
      {hint && <p className="form-field-hint" id={id ? `${id}-hint` : undefined}>{hint}</p>}
      {error && <p className="form-field-error" id={id ? `${id}-error` : `${normalizeFieldKey(label)}-error`} aria-live="polite">{error}</p>}
    </div>
  );
}
