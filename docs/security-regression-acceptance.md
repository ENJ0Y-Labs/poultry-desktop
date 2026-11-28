# Security, regression, and mock-data acceptance testing

This phase adds repeatable backend HTTP security checks and a cross-module synthetic farm acceptance scenario. All automated tests use isolated SQLite in-memory databases and disposable Spring application contexts. They must never point at `data/poultry.db`, a user's AppData database, a backup directory, or a real farm database.

## Automated gates

Run from the repository root:

```powershell
npm ci
npm run lint
npm test
```

Run backend checks from the repository root:

```powershell
.mvnw.cmd -f backend\pom.xml test
.mvnw.cmd -f backend\pom.xml verify
```

On macOS/Linux use `bash ./mvnw -f backend/pom.xml test` and `bash ./mvnw -f backend/pom.xml verify`.

Focused tests:

```powershell
.mvnw.cmd -f backend\pom.xml test -Dtest=SecurityAcceptanceIntegrationTest
.mvnw.cmd -f backend\pom.xml test -Dtest=MockFarmAcceptanceIntegrationTest
```

CI runs the frontend lint, full Vitest suite, production renderer build, backend compile, full backend test suite, Maven verification, and Windows Electron packaging. A green CI run proves automated checks only; it does not prove a human completed the desktop acceptance checklist below.

## Automated regression coverage matrix

| Requirement | Automated coverage | Required proof |
|---|---|---|
| LAN disabled by default | `app/main/backend-manager.test.js`, `app/main/network-interface.test.js` | Packaged, direct Spring Boot, and browser-development defaults remain loopback-only. LAN requires an explicit, freshly validated RFC1918 interface. Invalid or lost interfaces must not trigger wildcard binding or fallback to another adapter. |
| LAN lifecycle safety | `app/main/backend-manager.test.js` | Enable/disable transitions are serialized; only the selected address is bound; failed startup recovers to loopback; the URL is hidden when disabled; existing SQLite bytes remain unchanged. |
| Authentication and sessions | `SecurityAcceptanceIntegrationTest`, `AuthSessionLifetimeTest`, `AuthControllerCookieTest`, `AuthCookiePolicyTest`, `AuthCookieTest` | Anonymous protected reads/writes are rejected; session cookies follow the documented HttpOnly policy; logout, revocation, and expiry behave correctly. |
| Role and ownership boundaries | `SecurityAcceptanceIntegrationTest`, `ReportSubmissionIntegrationTest`, `ReportReviewHardeningIntegrationTest` | Workers can access only their own submissions and cannot call privileged APIs. Managers and Administrators can review other users' submissions. Administrator account management remains available. Manager-only reporting configuration and emergency-response permissions remain restricted. Role changes and suspension are enforced by the backend. |
| CSRF, Host, Origin, and CORS | `SecurityAcceptanceIntegrationTest`, `LanHostOriginSecurityTest` | Writes require the CSRF marker. LAN requests require the exact bound Host and exact same-origin Origin. Opaque `Origin: null`, cross-origin requests, missing Origin, and missing CSRF markers are rejected. Credentialed CORS is restricted to the explicit allow-list. Rejected writes do not mutate records. |
| Draft creation and submit idempotency | `ReportSubmissionIntegrationTest` | Same-key/same-payload retries return the original result. Reusing a key with different content is rejected. Submit retries do not duplicate lifecycle events, audit entries, or notifications. |
| Merge idempotency and transaction safety | `ReportReviewHardeningIntegrationTest`, `ReportSubmissionIntegrationTest` | Same-key merge retries return the original result and create exactly one official record. Different keys and cross-submission key reuse are rejected. Concurrent merges cannot duplicate records; transaction failures roll back official writes, provenance, and merge state. Approval alone does not write official records. |
| Responsive Worker UI | `app/renderer/src/components/AppShell.test.jsx`, `app/renderer/src/styles.theme.test.js` | Worker navigation exposes only Worker destinations; phone navigation and touch targets are Worker-scoped; Manager and Administrator retain the desktop canvas; tables remain inside scrollable regions. |
| Cross-module farm integrity | `MockFarmAcceptanceIntegrationTest` | A disposable synthetic Layer/Broiler farm reconciles operational entries against dashboard and report totals without touching real farm data. |

The role tests call HTTP/service boundaries directly. Hiding a button or route in React is never accepted as authorization.

### Focused commands

Run focused regression tests from the repository root:

```powershell
.mvnw.cmd -f backend\\pom.xml test -Dtest=SecurityAcceptanceIntegrationTest,LanHostOriginSecurityTest,ReportSubmissionIntegrationTest,ReportReviewHardeningIntegrationTest
.mvnw.cmd -f backend\\pom.xml test -Dtest=MockFarmAcceptanceIntegrationTest
npm test -- --run app/main/backend-manager.test.js app/main/network-interface.test.js app/renderer/src/components/AppShell.test.jsx app/renderer/src/styles.theme.test.js
```

Then run the full CI gates above. Focused tests do not replace the full suites.

## Synthetic farm acceptance scenario

`MockFarmAcceptanceIntegrationTest` creates a disposable farm with Layer and Broiler houses/batches, feed purchase and usage, mortality, daily operations, egg collection and sale, a customer, and an expense. It then checks that dashboard totals and farm reports reconcile with the inserted records.

Fixture values are explicitly synthetic:
- 500 Layer birds and 100 Broiler birds placed on 2026-11-01.
- 3 Broiler mortalities on 2026-11-03.
- 10 kg of mock Broiler feed purchased and 2 kg used.
- 300 good eggs and 5 cracked eggs collected; one 30-egg crate sold.
- A separate NGN 750.00 batch expense.

The test database is named in-memory and the Spring context is discarded after each test. Do not replace this with a persistent database path or add fixture records to a production database.

## Manual desktop acceptance checklist

Run this checklist only in a disposable Windows profile/database created for testing:

1. Create a fresh test farm and separate WORKER, MANAGER, and ADMINISTRATOR accounts. Confirm the backend starts loopback-only and no LAN URL is published by default.
2. Confirm an anonymous session cannot open protected farm data and that sign-in creates an HTTP-only session cookie.
3. Sign in as WORKER. Submit a report, attach a supported evidence file, and verify the attachment is shown only for the correct immutable version. Confirm the Worker cannot open the Manager queue or direct ledger pages.
4. Sign in as MANAGER. Review the Worker report, inspect its evidence, request changes, and verify the Worker can edit only the returned version. Re-submit and complete a valid review/merge.
5. Sign in as ADMINISTRATOR. Verify account administration remains available and the Administrator can inspect another user's submission, make a review decision, authorize an overrideable warning with a reason, and merge an approved report. Confirm self-review remains denied. Administrator review access does not grant Manager-only reporting schedule, threshold, or emergency-response configuration.
6. From a second device on the same trusted private Wi-Fi, verify Worker phone layouts at 320px, 360px, and 390px in light and dark themes. Check drafts, evidence, submit, refresh, direct links, back/forward, incident reporting, and sign out. This is real-device acceptance, not something a CSS unit test proves.
7. Attempt requests with a changed Host, cross-origin Origin, opaque `Origin: null`, missing Origin, and missing CSRF marker. Confirm each is rejected without writes. Disable LAN and confirm the old URL stops responding while loopback and existing farm data remain intact.
8. Enter mock Layer and Broiler daily records, mortality, feed purchase/usage, egg collection/sale, bird sale, and expenses. Reconcile the dashboard and farm/batch reports against the known entries.
9. Attempt invalid quantities, incompatible batch/feed types, future dates, duplicate submissions, overselling, and stale review data. Confirm rejected operations leave all official ledgers unchanged. Interrupt a report-submit response after server commit, retry with the same key, and confirm exactly one submission exists. Repeat for merge and confirm exactly one official record with provenance.
10. Create a backup, validate it, and restore it into the disposable test profile. Verify the expected records and evidence remain available.
11. Repeat a restore failure/rollback drill on Windows with a second disposable database. Verify the previous database is recovered and the application starts normally.
12. Remove the disposable profile only after retaining any test logs needed for a defect report.

Record manual outcomes, OS version, desktop release version, database schema version, and test date in the release checklist. Never mark a manual item complete based only on CI.

## Regression policy

- Do not weaken or delete an existing test to make a new test pass.
- Keep expected values explicit and deterministic; avoid relying on the current date, locale, host timezone, or live farm data.
- Add a regression test for each fixed defect at the owning layer (renderer, Electron main process, REST boundary, service/domain, or SQLite transaction).
- For authorization changes, test both allowed and denied roles at the HTTP boundary.
- For financial or population workflows, assert both the returned result and the persisted ledger/reconciliation state.
- For backup/restore, use temporary database files and verify both successful restore and failure recovery.
