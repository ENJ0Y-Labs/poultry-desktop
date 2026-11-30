# LAN portal audit: Worker and Administrator scope (Issue #342)

**Status: Step 0 audit; implementation is intentionally blocked pending review and product decisions.**

## Existing architecture

The repository already has the production same-origin browser workspace and Worker reporting portal. The relevant implementation is documented in `docs/lan-access.md`, `docs/lan-worker-portal.md`, and `AGENTS.md` under the LAN access and Worker portal sections.

| Concern | Existing implementation | Evidence |
|---|---|---|
| LAN listener | Opt-in, selected RFC1918 IPv4 only, host-controlled by Manager/Administrator, exact Host/Origin validation, CSRF marker on writes | `docs/lan-access.md`, `AuthFilter`, Issue #314 |
| Browser serving | Production React renderer is served by Spring Boot on the same origin | `AuthFilter.browserAsset`, `docs/lan-access.md` |
| Authentication | Existing account/session cookie and `/api/v1/auth` endpoints; LAN requests are constrained to the bound host and same origin | `AuthFilter`, `docs/session-cookie-policy.md` |
| Worker portal | Dedicated Worker shell; My Reports and Alerts & Reporting; Workers are default-denied outside an explicit API allow-list | `AppShell.allowedPagesForRole`, `AuthFilter.workerEndpoint`, `docs/lan-worker-portal.md` |
| Worker submissions | Backend-owned `ReportTypes`, draft/save/submit APIs, ownership checks, idempotency and Review Centre workflow | `ReportTypes`, `ReportSubmissionService`, `MyReportsPage` |
| Review workflow | Submissions remain non-official until authorized review/merge; MANAGER and ADMINISTRATOR can review other users' submissions | `ReportReviewService`, `ReportMergeTransactionService` |
| Administrator today | The existing desktop shell allows ADMINISTRATOR all desktop pages; backend role checks grant broad management access | `AppShell.allowedPagesForRole`, controller/service authorization |

## Current route and authorization matrix

This describes current behavior, not the proposed #342 portal permissions. All routes are under `/api/v1`.

| Route / surface | WORKER | MANAGER | ADMINISTRATOR | Current enforcement / notes |
|---|---|---|---|---|
| `auth/login`, `auth/status`, `auth/logout` | Public/login flow | Public/login flow | Public/login flow | Existing authentication endpoints; LAN Host/Origin checks still apply |
| `auth/me`, `health`, own `account` | Allowed | Allowed | Allowed | Worker allow-list |
| `submissions/**` | Own submissions only | Own submissions; submit | Own submissions; submit | Submitter service checks and ownership-scoped reads |
| `submissions/references` | Allowed | Allowed | Allowed | Backend returns report types and reference data |
| `incidents/**` | Own incidents | Farm-wide incident actions | Own incidents | Service and Worker allow-list checks |
| `review/notifications/**` | Own notifications | Own notifications | Own notifications | Recipient-scoped |
| `review/submissions/{id}/comments` | Own submission | Authorized review scope | Authorized review scope | Service authorization |
| Review queue, decisions, assignment, merge, corrections | Denied | Allowed, except own submission | Allowed, except own submission | Reviewer authorization |
| Review reporting schedules / thresholds | Denied | Allowed | Denied | Manager-only |
| `admin/users/**` | Denied | Denied | Allowed | Administrator-only |
| Farm, houses, batches, daily operations, feed, health, production, inventory, sales, expenses, reports, audit, settings, backup, imports | Denied | Desktop access | Desktop access | Workers default-denied by `AuthFilter`; management APIs are not currently a read-only Administrator portal surface |
| Static browser workspace | Served in LAN mode | Served in LAN mode | Served in LAN mode | Authentication/role routing occurs in the React app and protected APIs |

The full Worker route matrix and its existing manual acceptance checklist remain in `docs/lan-worker-portal.md`.

## #342 target role matrix

The issue's requested behavior implies a separate portal experience, not a role switch inside the existing desktop shell.

| Surface / operation | WORKER portal | ADMINISTRATOR portal | MANAGER desktop |
|---|---|---|---|
| Portal home and role-authorized submission cards | Yes | Yes | No portal access in this issue |
| Create/save/submit own report | Existing workflow | Existing authorized workflow | Existing desktop workflow |
| My submissions | Own only | Own only | Not part of portal |
| Manager Review Centre | No | No portal access | Desktop only |
| Farm records | No farm-wide read access specified | Read-only, farm-scoped, permitted categories only | Existing desktop permissions |
| Edit/delete/void/approve/merge farm records | No | Never from portal | Existing desktop permissions subject to backend rules |
| User administration, settings, host network controls | No | No | Existing desktop permissions |
| Direct access to desktop routes from portal session | 403 | 403 | Desktop session only |

## Critical security finding: Administrator session separation

A role check alone is insufficient to implement #342 safely.

Today, an authenticated ADMINISTRATOR session can access the existing desktop management APIs. The same-origin LAN browser workspace uses the existing session cookie. If that ordinary Administrator session is accepted by the portal, the user can call management write endpoints directly even if the portal UI hides those actions.

The host desktop and LAN browser also share the same backend process while LAN mode is enabled. Therefore, a blanket rule such as "deny Administrator writes whenever LAN mode is enabled" would break the host's legitimate desktop workflow.

**Required design before implementation:** introduce a server-verifiable portal-scoped session/context for LAN browser use, distinct from the host desktop session, or another equally strong server-side separation. The scope must be established by trusted host/backend code, not a renderer-supplied role/header/query parameter. Every request must enforce both role and session scope. A portal-scoped Administrator must be denied all writes to official farm-record endpoints, Review Centre actions, user administration, settings, backup/import operations, and LAN host controls. Read endpoints must be explicitly allow-listed and enforce the authenticated user's farm scope. Do not reuse the desktop Administrator's broad API permissions.

Do not infer that the LAN browser is untrusted or trusted based only on a client-supplied header. Do not expose session tokens to renderer JavaScript. Preserve HttpOnly cookies, exact Host/Origin checks, CSRF protection, audit behavior, and default-off host-controlled LAN mode.

## Submission and data integrity

- Worker and Administrator report cards must be driven by backend capabilities, not a renderer hardcoded list.
- The existing `ReportTypes` is the current source of truth for submission types. Any role-specific narrowing or expansion is a backend permission change and requires tests.
- Portal submissions must use the existing draft/version/submission workflow and client-generated idempotency keys. Retries must not create duplicate submissions.
- A submitted report remains pending in Manager Review and must not change official ledger totals until the existing authorized merge commits.
- Local drafts must remain recoverable after reload, connection loss, or an unknown submit outcome.
- Read-only farm data must come from existing APIs/services. Do not create a parallel data store or duplicate authoritative calculations.

## Open decisions required before implementation

1. **Farm validation gate:** Has at least one farm confirmed that Workers would use the portal from phones while working? Issue #342 explicitly makes this a validation gate.
2. **Administrator read categories:** Which exact categories should the Administrator portal expose read-only? The issue says "permitted categories" but does not enumerate them. A proposed allow-list must be reviewed before route access is added.
3. **Portal session model:** Approve a distinct portal-scoped session/context so an Administrator using the LAN portal cannot inherit the host desktop's write permissions. The existing LAN listener and same-origin session cookie do not by themselves provide this separation.
4. **Administrator submissions:** Confirm whether Administrators should receive every current `ReportTypes` card or a narrower backend-defined set. Current `ReportTypes.submittableBy` offers all types to WORKER, ADMINISTRATOR and MANAGER.
5. **Portal access boundary:** Confirm that MANAGER remains desktop-only, as specified, and that an Administrator using the host PC's desktop retains existing desktop access while an Administrator using a LAN portal session is read-only.

## Proposed implementation sequence after review

1. Agree and record the five decisions above; update the route/authorization matrix.
2. Implement and test server-side portal session scoping before exposing Administrator record reads.
3. Add explicit read-only, farm-scoped Administrator API allow-lists and negative tests for every write family.
4. Add the dedicated Administrator portal shell/home and permission-driven cards, reusing existing submission forms and workflow.
5. Add permitted read-only record views, with pending submissions visually distinct from official records.
6. Verify Worker and Administrator role routing, every protected route, idempotent submission retries, unchanged desktop behavior, full automated suites, and manual second-device acceptance on a disposable farm database.

## Verification plan

No code or permission changes are included in this audit-only change. Once implementation is approved, the minimum gates are:

- Backend HTTP/security integration tests for anonymous, Worker, portal-scoped Administrator, desktop Administrator and Manager sessions.
- Positive tests for each permitted read route and negative 403 tests for each prohibited write/management route.
- Farm-scope isolation tests across every portal read endpoint.
- Submission idempotency, draft recovery, pending-review and unchanged-official-ledger tests.
- Existing Worker portal, Review Centre, LAN security, frontend, backend, lint and build suites.
- Manual Worker and Administrator testing from a second device on the trusted farm LAN, with environment/version/schema/date/outcome recorded. Automated tests do not substitute for this acceptance.

**No production implementation should begin until the farm validation gate and session/read-scope decisions are reviewed.**
