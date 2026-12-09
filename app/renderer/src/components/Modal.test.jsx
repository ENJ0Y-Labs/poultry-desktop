import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { ConfirmAction, Modal, ModalForm } from "./Modal.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import MultiStepForm from "./MultiStepForm.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "./ValidatedForm.jsx";

describe("Modal", () => {
  it("moves focus into the dialog and restores focus to the opener", async () => {
    // eslint-disable-next-line no-unused-vars -- rendered as a JSX component below
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open modal</button>
          <Modal open={open} onClose={() => setOpen(false)} title="Create record">
            <input aria-label="Record name" />
          </Modal>
        </>
      );
    }

    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open modal" });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Record name" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it("requires an explicit discard choice when the form is dirty", () => {
    const onClose = vi.fn();
    const onDiscard = vi.fn();
    render(<Modal open onClose={onClose} onDiscard={onDiscard} title="Edit record" isDirty>
      <input aria-label="Name" />
    </Modal>);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps keyboard focus inside the dialog", () => {
    render(<Modal open onClose={() => {}} title="Keyboard dialog">
      <button type="button">First action</button>
      <button type="button">Last action</button>
    </Modal>);
    const close = screen.getByRole("button", { name: "Close dialog" });
    const last = screen.getByRole("button", { name: "Last action" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(close).toHaveFocus();
    close.focus();
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });

  it("does not close while a submission is loading", () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="Save record" loading>
      <input aria-label="Name" />
    </Modal>);

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".pomas-modal-backdrop"));
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows a review before submitting a standard input modal and allows editing", async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    // eslint-disable-next-line no-unused-vars -- rendered as a JSX component below
    function Harness() {
      const [name, setName] = useState("Starter feed");
      return (
        <ModalForm title="Feed record" triggerLabel="Add feed">
          <ValidatedForm onSubmit={submit}>
            <label>Feed name<input name="feedName" required value={name} onChange={event => setName(event.target.value)} /></label>
            <label>Quantity<input name="quantity" type="number" value="25" readOnly /></label>
            <button type="submit">Save feed</button>
          </ValidatedForm>
        </ModalForm>
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Add feed" }));
    fireEvent.click(screen.getByRole("button", { name: "Save feed" }));

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Review your entry" })).toBeInTheDocument();
    expect(screen.getByText("Starter feed")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit details" }));
    fireEvent.change(screen.getByLabelText("Feed name"), { target: { value: "Grower feed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save feed" }));
    expect(screen.getByText("Grower feed")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  });

  it("does not add a duplicate review step to an existing multi-step workflow", () => {
    render(<ModalForm title="Batch" triggerLabel="Add batch">
      <form onSubmit={event => event.preventDefault()}>
        <nav className="workflow-progress" aria-label="Form progress" />
        <button type="submit">Save batch</button>
      </form>
    </ModalForm>);
    fireEvent.click(screen.getByRole("button", { name: "Add batch" }));
    fireEvent.click(screen.getByRole("button", { name: "Save batch" }));
    expect(screen.queryByRole("heading", { name: "Review your entry" })).not.toBeInTheDocument();
  });

  it("keeps a multi-step modal on its review step until the operator explicitly saves", () => {
    const submit = vi.fn();
    render(
      <ModalForm title="Batch" triggerLabel="Add batch">
        <MultiStepForm
          onSubmit={submit}
          steps={[
            { title: "Details", content: <label>Batch code<input required name="batchCode" /></label> },
            { title: "Review", content: <p>Review the complete batch before creating it.</p> },
          ]}
        />
      </ModalForm>
    );

    fireEvent.click(screen.getByRole("button", { name: "Add batch" }));
    fireEvent.change(screen.getByLabelText("Batch code"), { target: { value: "L-2027-001" } });
    fireEvent.submit(screen.getByLabelText("Batch code").closest("form"));

    expect(screen.getByText("STEP 2 OF 2")).toBeInTheDocument();
    expect(screen.getByText("Review the complete batch before creating it.")).toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).toHaveBeenCalledTimes(1);
  });
  it("requires confirmation before running a destructive action", async () => {
    const onConfirm = vi.fn();
    render(<ConfirmAction title="Archive supplier?" description="Archive this supplier?" triggerLabel="Archive" confirmLabel="Archive supplier" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Archive supplier" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("renders an accessible error message", () => {
    render(<Modal open onClose={() => {}} title="Save record" error="The server rejected this record.">
      <p>Form content</p>
    </Modal>);
    expect(screen.getByRole("alert")).toHaveTextContent("The server rejected this record.");
  });
});
