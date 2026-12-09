# Numeric input formatting

Numeric entry fields display thousands separators while idle and show an ungrouped value while focused. The shared `NumericInput` component removes grouping separators before invoking the existing change handler, so form state, parsing, API requests, and persisted values continue to receive plain numeric strings.

The component preserves decimal digits without rounding. It retains field constraints (`required`, `min`, `max`, and `step`), which shared form validation enforces for these text-backed numeric controls. Money remains entered in naira and continues through the existing `parseNairaToKobo` conversion.

Formatting uses the Nigerian locale (`en-NG`) and is presentation-only. It does not alter calculations or backend contracts.

## Verification

Run focused renderer tests:

```powershell
npm test -- app/renderer/src/components/NumericInput.test.jsx app/renderer/src/utils/formValidation.test.js app/renderer/src/components/AnalyticsCharts.test.jsx
```

Then run `npm test` and `npm run build`.
