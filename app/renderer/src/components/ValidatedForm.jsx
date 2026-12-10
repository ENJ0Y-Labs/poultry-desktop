import React, { useCallback, useEffect, useRef, useState } from "react";
import { getFormControlKey, mapBackendFieldErrors, normalizeFieldKey, setActiveValidationForm, validateForm } from "../utils/formValidation.js";

function childText(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (!React.isValidElement(child) || child.type === "small" || child.props?.className?.includes("required-indicator") || ["input", "select", "textarea", "button", "option"].includes(child.type)) return "";
    return childText(child.props.children);
  }).join(" ").replace(/\s+/g, " ").trim();
}

function fieldKey(control, inheritedLabel = "") {
  const label = inheritedLabel.replace(/\s+\(required\)$/i, "");
  return normalizeFieldKey(control.props.name || label || control.props.id || "field");
}

function containsRequiredControl(children) {
  let required = false;
  React.Children.forEach(children, child => {
    if (!React.isValidElement(child)) return;
    if (["input", "select", "textarea"].includes(typeof child.type === "string" ? child.type : "") && child.props.required) {
      required = true;
    } else if (child.props.children && containsRequiredControl(child.props.children)) {
      required = true;
    }
  });
  return required;
}

function findSingleControl(children) {
  const controls = [];
  const visit = nodes => React.Children.forEach(nodes, node => {
    if (!React.isValidElement(node)) return;
    if ((typeof node.type === "string" && ["input", "select", "textarea"].includes(node.type))
      || node.type?.name === "NumericInput") {
      controls.push(node);
      return;
    }
    if (node.props.children) visit(node.props.children);
  });
  visit(children);
  return controls.length === 1 ? controls[0] : null;
}

function supportsPlaceholder(control) {
  if (!control) return false;
  if (control.type?.name === "NumericInput") return true;
  if (control.type === "textarea" || control.type === "select") return true;
  if (control.type !== "input") return false;
  return !["date", "datetime-local", "month", "time", "week", "file", "checkbox", "radio", "range", "color", "hidden", "image", "button", "submit", "reset"].includes(String(control.props.type || "text").toLowerCase());
}

function enhanceChildren(children, errors, clearError, pending, inheritedLabel = "") {
  return React.Children.map(children, child => {
    if (!React.isValidElement(child)) return child;

    if (child.type?.name === "FormField" && typeof child.props.label === "string") {
      const key = normalizeFieldKey(child.props.label);
      const control = findSingleControl(child.props.children);
      const required = child.props.required || control?.props.required;
      const fieldLabel = required ? `${child.props.label} (required)` : child.props.label;
      const placeholderMode = supportsPlaceholder(control);
      return React.cloneElement(child, { error: errors[key], placeholderMode }, enhanceChildren(child.props.children, errors, clearError, pending, fieldLabel));
    }

    if (child.type === "label") {
      const labelText = childText(child.props.children);
      const fieldControl = findSingleControl(child.props.children);
      const placeholderMode = supportsPlaceholder(fieldControl);
      const fieldLabel = fieldControl?.props.required ? `${labelText} (required)` : labelText;
      let controlName = "";
      const inspect = nodes => React.Children.forEach(nodes, node => {
        if (!React.isValidElement(node)) return;
        if (["input", "select", "textarea"].includes(typeof node.type === "string" ? node.type : "")) {
          controlName = fieldKey(node, labelText);
        } else if (node.props.children) inspect(node.props.children);
      });
      inspect(child.props.children);
      const error = errors[controlName];
      const wrapperClass = String(child.props.className || "").split(" ").includes("full") ? "validated-field full" : "validated-field";
      const enhancedLabelChildren = enhanceChildren(child.props.children, errors, clearError, pending, fieldLabel);
      const showRequired = containsRequiredControl(child.props.children);
      return <div className={wrapperClass}>
        {React.cloneElement(child, {
          className: [child.props.className, placeholderMode ? "placeholder-field-label" : ""].filter(Boolean).join(" "),
        }, enhancedLabelChildren)}
        {showRequired && !placeholderMode && <span className="required-indicator" aria-hidden="true"> *</span>}
        {error && <small id={`${controlName}-error`} className="field-error" aria-live="polite">{error}</small>}
      </div>;
    }

    if (child.type?.name === "NumericInput") {
      const placeholder = inheritedLabel
        ? child.props.required && !/\(required\)/i.test(inheritedLabel)
          ? `${inheritedLabel} (required)`
          : inheritedLabel
        : child.props.placeholder;
      return React.cloneElement(child, {
        placeholder,
        "aria-label": child.props["aria-label"] || (inheritedLabel ? inheritedLabel.replace(/\s+\(required\)$/i, "") : undefined),
      });
    }

    if (typeof child.type === "string" && ["input", "select", "textarea"].includes(child.type)) {
      const key = fieldKey(child, inheritedLabel);
      const error = errors[key];
      const existingPlaceholder = String(child.props.placeholder || "").trim();
      const exampleHint = /^(?:e\.g\.?|for example)\s*[:,]?\s*(.+)$/i.exec(existingPlaceholder);
      const basePlaceholder = inheritedLabel
        ? exampleHint ? `${inheritedLabel}, e.g. ${exampleHint[1]}` : inheritedLabel
        : existingPlaceholder;
      const placeholder = inheritedLabel && child.type !== "select" && supportsPlaceholder(child)
        ? child.props.required && !/\(required\)/i.test(basePlaceholder)
          ? `${basePlaceholder} (required)`
          : basePlaceholder
        : child.props.placeholder;
      let controlChildren = child.props.children;
      if (inheritedLabel && child.type === "select") {
        const options = React.Children.toArray(controlChildren);
        const emptyOptionIndex = options.findIndex(option =>
          React.isValidElement(option) && option.type === "option" && String(option.props.value ?? "") === ""
        );
        if (emptyOptionIndex === -1) {
          controlChildren = [<option key="placeholder" value="" disabled>{inheritedLabel}</option>, controlChildren];
        } else {
          const currentPrompt = childText(options[emptyOptionIndex].props.children);
          const promptText = currentPrompt || inheritedLabel;
          const markedPrompt = child.props.required && !/\(required\)/i.test(promptText)
            ? `${promptText} (required)`
            : promptText;
          if (markedPrompt !== currentPrompt) {
            options[emptyOptionIndex] = React.cloneElement(options[emptyOptionIndex], {}, markedPrompt);
            controlChildren = options;
          }
        }
      }
      return React.cloneElement(child, {
        placeholder,
        "aria-invalid": error ? "true" : undefined,
        "aria-describedby": error ? [child.props["aria-describedby"], `${key}-error`].filter(Boolean).join(" ") : child.props["aria-describedby"],
        onChange: event => {
          child.props.onChange?.(event);
          clearError(key);
        },
      }, controlChildren);
    }

    if (typeof child.type === "string" && child.type === "button" &&
      (child.props.type === "submit" || !child.props.type)) {
      return React.cloneElement(child, { disabled: pending || child.props.disabled });
    }

    if (child.props?.children) {
      return React.cloneElement(child, {}, enhanceChildren(child.props.children, errors, clearError, pending, inheritedLabel));
    }
    return child;
  });
}

export default function ValidatedForm({ onSubmit, validate, children, ...props }) {
  const formRef = useRef(null);
  const pendingRef = useRef(false);
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);

  useEffect(() => {
    function handleBackendValidation(event) {
      if (event.detail?.form && event.detail.form !== formRef.current) return;
      const mapped = mapBackendFieldErrors(event.detail?.details || event.detail, formRef.current);
      if (Object.keys(mapped).length) setErrors(mapped);
    }
    window.addEventListener("pomas:form-validation-error", handleBackendValidation);
    return () => window.removeEventListener("pomas:form-validation-error", handleBackendValidation);
  }, []);

  const clearError = useCallback(key => {
    setErrors(current => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pendingRef.current) return;

    const nextErrors = { ...validateForm(formRef.current), ...(validate?.(formRef.current) || {}) };
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstInvalid = Array.from(formRef.current?.elements || []).find(control => nextErrors[getFormControlKey(control)]);
      firstInvalid?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setActiveValidationForm(formRef.current);
    try {
      await onSubmit?.(event);
    } finally {
      setActiveValidationForm(null);
      pendingRef.current = false;
      setPending(false);
    }
  }

  const formClassName = ["placeholder-form", props.className].filter(Boolean).join(" ");

  return <>
    {Object.keys(errors).length > 0 && <div className="validation-summary" role="alert" aria-live="polite">
      <strong>Please correct the following fields:</strong>
      <ul>{Object.values(errors).map((message, index) => <li key={index}>{message}</li>)}</ul>
    </div>}
    <form {...props} className={formClassName} ref={formRef} noValidate onSubmit={handleSubmit} aria-busy={pending || undefined}>
      {enhanceChildren(children, errors, clearError, pending)}
    </form>
  </>;
}
