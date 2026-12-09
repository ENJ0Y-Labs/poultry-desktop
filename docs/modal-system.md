# Shared modal system

Short data-entry forms and confirmations use the shared renderer primitive in
`app/renderer/src/components/Modal.jsx`. The primitive is presentation-only:
form handlers, validation, API requests, calculations, and persistence remain in
the existing page/context and Spring Boot layers.

## Component contract

- `Modal` provides small, medium, and large dialog widths.
- `ModalForm` supplies a trigger for a short form and closes after a successful
  submit when the existing handler enters and leaves its shared saving state
  without setting an error.
- `ConfirmAction` provides an explicit confirmation step for destructive
  actions such as archiving a supplier.
- A dirty form cannot be dismissed accidentally. Escape, the close control,
  and backdrop dismissal show a discard choice with **Keep editing** and
  **Discard changes** actions. Discard callbacks restore the form state to its
  initial defaults; successful submissions keep using the existing page handlers.
- Focus moves into the dialog, Tab/Shift+Tab stay inside it, and focus returns
  to the element that opened it when the dialog closes.
- The page behind an open dialog cannot scroll. Dialog content scrolls within
  the available window height.
- Loading prevents dismissal and duplicate form submission. Errors are exposed
  through an alert region.
- Standard input forms opened through `ModalForm` first show a read-only review
  of their entered values. **Edit details** returns to the original form without
  clearing values; **Confirm and save** invokes the existing submit handler.
  Password values are never displayed. Hidden, disabled, and non-data controls
  are omitted from the summary.
- Existing `MultiStepForm` workflows retain their own final review step and
  must not receive a second generic review.
- Keep only one dialog active at a time. Do not put import previews or large
  data tables inside a modal.

## Forms migrated

- Daily notes, feed usage, mortality, culling, and water records
- Customer and expense records
- Health, drug, and vaccination records
- Egg collection, egg sale, weight, and bird sale records
- Inventory item and stock movement forms
- Feed purchase and supplier forms
- Supplier archiving confirmation

- Worker report composition (Issue #355): report cards and submission history
  remain on the Worker page, while the selected form opens in a large shared modal.
  Existing page handlers continue to own validation, local recovery, idempotency,
  evidence uploads and submission. Dirty form dismissal requires an explicit choice.

Feed product configuration, opening-stock entry, feed conversion configuration,
batch setup, and other longer workflows remain inline until their own interaction
design is reviewed. Do not force a complex workflow into a modal merely to make
the page look shorter.

## Automated checks

Run focused modal and page tests:

```powershell
npm test -- Modal
npm test -- DailyWorkPage
npm test -- FeedStockPage
npm test -- App.test.jsx
```

Then run the repository checks:

```powershell
npm test
npm run lint
npm run build
```

## Manual validation

Use a disposable farm database. Never reset or modify a real farm database for
this test.

1. Run `npm run dev:browser:all` and open the local Pomas UI.
2. Open each migrated form from its trigger. Confirm supported controls use clear placeholders, associated accessible names remain available, native date/time and file controls retain visible labels, and submit a valid mock record.
3. Cause a validation/API error. Confirm the dialog remains open, the error is
   announced, and entered values remain available for correction.
4. Enter data, then press Escape. Confirm the discard choice appears and the
   form remains open when **Keep editing** is selected.
5. Repeat using the close control and by clicking the backdrop. Confirm dirty
   input is not silently discarded.
6. Choose **Discard changes** and confirm the dialog closes.
7. Submit while the backend is unavailable or slow. Confirm loading is visible,
   dismissal is blocked, and repeated submission is prevented.
8. Verify focus enters the dialog, keyboard navigation stays inside it, and
   focus returns to the trigger after closing.
9. Check long content and internal scrolling at 1366×768 and the supported
   minimum window size of 1100×650.
10. Archive a test supplier and confirm the action requires an explicit
    confirmation. Verify its historical purchase references remain visible.

Browser mode validates React dialog behavior. Recheck the same supported sizes
in the Electron window when the desktop development launcher is available.


## Batch cancellation confirmation

Batch cancellation uses the shared in-app `Modal`, not browser-native
`window.prompt()` or `window.confirm()`. The operator must enter a reason
and explicitly confirm before the page calls the existing cancellation handler.
The backend remains authoritative and rejects cancellation when dependent
operational or financial records exist. On failure, keep the dialog open so the
operator can read the app-level error and decide what to do next.
