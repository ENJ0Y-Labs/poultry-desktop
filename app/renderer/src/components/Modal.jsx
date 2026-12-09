import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./Modal.css";

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])",
  "select:not([disabled])", "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function Modal({
  open, onClose, title, description, icon, size = "medium",
  loading = false, error = "", isDirty = false, onDiscard, children, footer, initialFocusSelector,
}) {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const latestRef = useRef({ onClose, isDirty, loading });
  latestRef.current = { onClose, isDirty, loading };

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const preferred = initialFocusSelector ? dialogRef.current?.querySelector(initialFocusSelector) : null;
      const first = preferred || dialogRef.current?.querySelector("input:not([disabled]), select:not([disabled]), textarea:not([disabled])") || dialogRef.current?.querySelector(FOCUSABLE);
      (first || dialogRef.current)?.focus();
    }, 0);

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (latestRef.current.loading) return;
        if (latestRef.current.isDirty) setConfirmDiscard(true);
        else latestRef.current.onClose?.();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...(dialogRef.current?.querySelectorAll(FOCUSABLE) || [])]
        .filter(item => !item.closest("[hidden]") && item.getAttribute("aria-hidden") !== "true");
      if (!items.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) setConfirmDiscard(false);
  }, [open]);

  if (!open) return null;

  function requestClose() {
    if (loading) return;
    if (isDirty) setConfirmDiscard(true);
    else onClose?.();
  }

  return createPortal(
    <div
      className="pomas-modal-backdrop"
      onMouseDown={event => {
        if (event.target !== event.currentTarget || loading) return;
        requestClose();
      }}
    >
      <section
        ref={dialogRef}
        className={`pomas-modal pomas-modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pomas-modal-title"
        aria-describedby={description ? "pomas-modal-description" : undefined}
        tabIndex={-1}
      >
        <header className="pomas-modal-header">
          <div className="pomas-modal-heading">
            {icon && <span className="pomas-modal-icon" aria-hidden="true">{icon}</span>}
            <div>
              <h2 id="pomas-modal-title">{title}</h2>
              {description && <p id="pomas-modal-description">{description}</p>}
            </div>
          </div>
          <button type="button" className="pomas-modal-close" aria-label="Close dialog" onClick={requestClose} disabled={loading}>×</button>
        </header>

        <div className="pomas-modal-content">
          {error && <div className="error" role="alert">{error}</div>}
          {children}
          {confirmDiscard && (
            <div className="pomas-modal-discard" role="alert" aria-labelledby="pomas-discard-title">
              <strong id="pomas-discard-title">Discard unsaved changes?</strong>
              <p>Your entries have not been saved. Discarding will close this form and lose those changes.</p>
              <div className="pomas-modal-actions">
                <button type="button" className="secondary-button" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
                <button type="button" className="danger-button" onClick={() => { setConfirmDiscard(false); onDiscard?.(); onClose?.(); }}>Discard changes</button>
              </div>
            </div>
          )}
        </div>
        {footer && <footer className="pomas-modal-footer">{footer}</footer>}
        {loading && <div className="pomas-modal-loading" role="status" aria-live="polite">Saving…</div>}
      </section>
    </div>,
    document.body
  );
}

function summarizeForm(form) {
  return [...form.elements]
    .filter(control => {
      if (!control.name && !control.id && !control.getAttribute("aria-label") && !control.labels?.length) return false;
      if (control.disabled || control.closest("[hidden]")) return false;
      if (["button", "submit", "reset", "hidden", "file", "image"].includes(control.type)) return false;
      if (control.type === "radio" && !control.checked) return false;
      return ["INPUT", "SELECT", "TEXTAREA"].includes(control.tagName);
    })
    .map(control => {
      const label = control.labels?.[0] || control.closest("label");
      const labelCopy = label?.cloneNode(true);
      labelCopy?.querySelectorAll(".field-error, .required-indicator, small, input, select, textarea, button").forEach(node => node.remove());
      const name = (labelCopy?.textContent || control.getAttribute("aria-label") || control.name || control.id || "Field")
        .replace(/\s+/g, " ").replace(/\*/g, "").trim();
      let value;
      if (control.type === "password") {
        value = control.value ? "Provided (hidden)" : "Not provided";
      } else if (control.type === "checkbox") {
        value = control.checked ? (control.value && control.value !== "on" ? control.value : "Yes") : "No";
      } else if (control.tagName === "SELECT") {
        value = [...control.selectedOptions].map(option => option.textContent.trim()).join(", ") || "Not selected";
      } else {
        value = String(control.value || "").trim() || "Not provided";
      }
      return { name, value };
    });
}

export function ModalForm({
  title, description, triggerLabel, triggerClassName = "primary-button",
  size = "medium", loading = false, error = "", openSignal = 0, onDiscard, children,
}) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewRows, setReviewRows] = useState([]);
  const formRootRef = useRef(null);
  const reviewEditRef = useRef(null);
  const bypassReviewRef = useRef(false);
  const sawLoadingRef = useRef(false);

  useEffect(() => {
    if (openSignal) {
      setDirty(false);
      setSubmitted(false);
      setReviewing(false);
      sawLoadingRef.current = false;
      setOpen(true);
    }
  }, [openSignal]);

  useEffect(() => {
    if (reviewing) reviewEditRef.current?.focus();
  }, [reviewing]);

  useEffect(() => {
    if (loading) sawLoadingRef.current = true;
    if (submitted && sawLoadingRef.current && !loading) {
      setSubmitted(false);
      sawLoadingRef.current = false;
      if (!error) close();
    }
  }, [loading, submitted, error]);

  function show() {
    setDirty(false);
    setSubmitted(false);
    setReviewing(false);
    sawLoadingRef.current = false;
    setOpen(true);
  }

  function close() {
    if (loading) return;
    setOpen(false);
    setDirty(false);
    setReviewing(false);
  }

  function interceptSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (bypassReviewRef.current) {
      bypassReviewRef.current = false;
      setSubmitted(true);
      return;
    }
    if (form.querySelector(".workflow-progress")) {
      setSubmitted(true);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setReviewRows(summarizeForm(form));
    setReviewing(true);
  }

  function confirmSave() {
    const form = formRootRef.current?.querySelector("form");
    if (!form || loading) return;
    bypassReviewRef.current = true;
    setReviewing(false);
    form.requestSubmit();
  }

  return (
    <>
      <button type="button" className={triggerClassName} onClick={show} disabled={loading}>{triggerLabel}</button>
      <Modal
        open={open}
        onClose={close}
        title={title}
        description={description}
        size={size}
        loading={loading}
        error={error}
        isDirty={dirty}
        onDiscard={onDiscard}
      >
        <div ref={formRootRef} onInputCapture={() => setDirty(true)} onChangeCapture={() => setDirty(true)} onSubmitCapture={interceptSubmit}>
          <div hidden={reviewing}>
            <fieldset className="pomas-modal-form-fieldset" disabled={loading}>{children}</fieldset>
          </div>
          {reviewing && (
            <section className="pomas-modal-review" aria-labelledby="pomas-modal-review-title">
              <h3 id="pomas-modal-review-title">Review your entry</h3>
              <p className="muted">Check the details before saving. Choose Edit to make changes.</p>
              {reviewRows.length ? (
                <dl className="workflow-review">
                  {reviewRows.map((row, index) => <div key={`${row.name}-${index}`}><dt>{row.name}</dt><dd>{row.value}</dd></div>)}
                </dl>
              ) : <p className="muted">No form values were found. You can still edit the form or confirm to continue.</p>}
              <div className="pomas-modal-actions">
                <button ref={reviewEditRef} type="button" className="secondary-button" disabled={loading} onClick={() => setReviewing(false)}>Edit details</button>
                <button type="button" disabled={loading} onClick={confirmSave}>Confirm and save</button>
              </div>
            </section>
          )}
        </div>
      </Modal>
    </>
  );
}

export function ConfirmAction({
  title, description, confirmLabel = "Confirm", triggerLabel,
  tone = "danger", loading = false, error = "", onConfirm,
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (submitted && !busy && !loading) {
      setSubmitted(false);
      if (!error) setOpen(false);
    }
  }, [submitted, busy, loading, error]);

  async function confirm() {
    if (loading || busy) return;
    setBusy(true);
    setSubmitted(true);
    try {
      await onConfirm?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={tone === "danger" ? "danger-button" : "secondary-button"} disabled={loading || busy} onClick={() => setOpen(true)}>{triggerLabel}</button>
      <Modal
        open={open}
        onClose={() => { if (!busy && !loading) setOpen(false); }}
        title={title}
        description={description}
        size="small"
        loading={busy || loading}
        error={error}
        footer={
          <div className="pomas-modal-actions">
            <button type="button" className="secondary-button" disabled={busy || loading} onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className={tone === "danger" ? "danger-button" : ""} disabled={busy || loading} onClick={confirm}>{busy || loading ? "Working…" : confirmLabel}</button>
          </div>
        }
      >
        <p className="muted">This action may affect how this record is used in future farm operations. Historical records are preserved where the application supports archiving.</p>
      </Modal>
    </>
  );
}
