# LAN worker reporting portal (Issue #345)

The LAN browser workspace for Workers is a lightweight **reporting portal**. It is not a copy of the desktop application.

| Surface | Purpose | Who |
|---|---|---|
| Desktop app | Manage the farm: records, inventory, finances, reports, settings, host network controls | MANAGER, ADMINISTRATOR |
| LAN worker portal | Report what happened on the farm from a phone browser | WORKER |
| Review Centre (desktop) | Decide which submissions become official records | MANAGER, ADMINISTRATOR |

The portal reuses the existing Spring Boot API, authentication, validation and submission workflow. It adds no backend, database, auth system, router or API style. Enabling LAN access, the security boundary and the operator steps are in `docs/lan-access.md`.

## Step 0 audit: what already existed

The audit of the repository at the start of Issue #345 found that most of the issue was already implemented by Issues #300, #314, #315, #316 and #317.

| Requirement in #345 | Status | Where |
|---|---|---|
| Opt-in, host-controlled LAN mode, exact private IPv4 bind, Host/Origin validation, same-origin cookies, CSRF marker | Existing | `AuthFilter`, `docs/lan-access.md` |
| Worker lands in a Worker-only layout, never the desktop shell or onboarding | Existing | `AppShell` (`data-role="WORKER"`), `App.jsx` |
| Workers cannot reach desktop or management APIs | Existing | `AuthFilter.workerEndpoint` default-deny, `RoleAuthorization` |
| Workers read only their own submissions | Existing | `ReportSubmissionService.getOwned`, `docs/worker-authorization-boundaries.md` |
| Idempotent create and submit, drafts survive a dropped connection | Existing | Issue #300, `MyReportsPage` local drafts |
| Submissions go to Manager Review and never write official records until merge | Existing | `ReportReviewService`, `ReportMergeTransactionService` |
| "Returned" state with Worker correction and resubmission | Existing | `CHANGES_REQUESTED` lifecycle status |
| Home with one card per authorized report type | **Added in #345** | `MyReportsPage` report cards |
| Authorized report types come from the backend | **Added in #345** | `ReportTypes`, `reportTypes` in `/submissions/references` |
| Backend rejects report types it does not offer | **Added in #345** | `ReportSubmissionService.validateRequest` |
| Automated Worker 403 matrix across desktop routes | **Added in #345** | `WorkerPortalBoundaryIntegrationTest` |
| Route and authorization matrix documented | **Added in #345** | this file |
| `AGENTS.md` LAN statements consistent with Issue #314 | **Fixed in #345** | `AGENTS.md` sections 5, 23, 36 |

## Route and authorization matrix

Enforcement is layered. `AuthFilter` default-denies Workers before a request reaches a controller. Services then enforce role and resource ownership. Renderer navigation is never an authorization check.

| Route (under `/api/v1`) | WORKER | MANAGER | ADMINISTRATOR | Server check |
|---|---|---|---|---|
| `auth/**` (login, status, logout) | public | public | public | `AuthFilter` public endpoint |
| `auth/me`, `health` | yes | yes | yes | `AuthFilter.workerEndpoint` |
| `account/**` (own account) | yes | yes | yes | `AuthFilter.workerEndpoint` |
| `submissions` (list own, create), `submissions/{id}` (own), `/submit`, `/attachments` | yes, own only | yes, own only | yes, own only | `RoleAuthorization.requireReportSubmitter`, owner lookup returns 404 for another user's submission |
| `submissions/references` (batches, feed types, `reportTypes`) | yes | yes | yes | `requireReportSubmitter` |
| `incidents/**` | own incidents | farm-wide | own incidents | `AuthFilter.workerEndpoint`, `FarmIncidentService` |
| `review/notifications/**` | own | own | own | `AuthFilter.workerEndpoint`, recipient-scoped |
| `review/submissions/{id}/comments` | own submission only | any | any | `AuthFilter.workerEndpoint`, service check |
| `review/queue`, review detail, decisions, assignment, merge, corrections | **403** | yes (not own submission) | yes (not own submission) | `AuthFilter` default-deny, `requireReviewer` |
| `review/reporting/**` (schedules, thresholds) | **403** | yes | **403** | `AuthFilter`, `requireManager` |
| `admin/users/**` | **403** | **403** | yes | `AuthFilter`, `requireAdministrator` |
| `farm`, `houses`, `batches/**`, `feed/**`, `inventory/**`, `suppliers`, `customers`, `sales`, `expenses`, `pricing`, `reports/**`, `attention`, `audit`, `settings`, `backup`, `imports` | **403** | yes | yes | `AuthFilter` default-deny |
| Static browser workspace (`/`, `/assets/**`) | served while LAN mode is on | served | served | `AuthFilter.browserAsset` |

Host controls are not an HTTP route. Enabling or disabling LAN access is an Electron IPC operation that revalidates a live MANAGER or ADMINISTRATOR session in the desktop host. A browser on the LAN cannot call it.

## Worker experience

1. Open the Browser URL shown on the host (Settings, Network access) and sign in.
2. The home screen shows one card per report type the backend lists for the account. Choosing a card opens that report form.
3. Save a draft, or submit for review. Submission is explicit and idempotent.
4. Submission history shows each report's status, including changes requested. A returned report can be edited and resubmitted.

Cards come from `reportTypes` in `GET /api/v1/submissions/references`. If the list is missing (an older backend, or cached references while offline), the renderer shows every known form. That fallback is presentation only: the backend still rejects any type it does not offer.

## Decisions and open items for the owner

- **Sales and expense reports for Workers.** `ReportTypes.ALL` currently includes `EXPENSE`, `BIRD_SALE` and `EGG_SALE`, and every submitter role may submit them. The Issue #345 text describes the portal as "report what happened" with finance and sales out of scope. Removing these types from the Worker list is a permission change. It needs explicit owner approval and a matching change to `ReportTypes.submittableBy`, the card tests and this matrix. It has not been done.
- **Modal forms.** Choosing a card selects the form in place rather than opening a modal. The existing draft, reconcile and idempotency logic lives in the same page, and a modal wrapper is a separate, larger change.
- **Manual acceptance.** Test with separate disposable Worker and Manager accounts on a second phone over the LAN, against a disposable database, and record the outcome separately from automated tests. Not run as part of this change.

## Verification

```powershell
npm test -- --run app/renderer/src/pages/MyReportsPage.test.jsx app/renderer/src/App.test.jsx
.\mvnw.cmd -f backend\pom.xml test -Dtest=WorkerPortalBoundaryIntegrationTest,SecurityAcceptanceIntegrationTest,ReportSubmissionIntegrationTest
npm run lint
npm run build
npm run backend:verify
```
