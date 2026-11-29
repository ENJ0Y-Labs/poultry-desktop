# LAN worker reporting portal (Issue #345)

Date: 2026-11-29

## Context

Issue #345 asked for a lightweight LAN portal where Workers submit farm activity reports from phones. An audit found that Issues #300 and #314 to #317 already provide LAN mode, the Worker-only phone workspace, own-submission scoping, idempotent submission and the Review Centre flow. See `docs/lan-worker-portal.md`.

## Decisions (owner-approved by the Issue #345 request)

1. The portal extends the existing Worker workspace. No new router, backend, database, auth flow or API style.
2. The backend owns the list of report types an account may submit (`ReportTypes`), returns it as `reportTypes` from `GET /api/v1/submissions/references`, and rejects other types with `INVALID_REPORT_TYPE`. Renderer cards are presentation only.
3. Workers keep access to every report type, including `EXPENSE`, `BIRD_SALE` and `EGG_SALE`. They are reports that enter Manager Review, not management features, and no permission changed.
4. Cards select the form in place. A modal presentation is deferred to a separate change.
5. `AGENTS.md` LAN and phone-width statements were reconciled with Issues #314 to #316.

## Consequences

- Any change to which roles may submit which types needs owner approval and a test and matrix update.
- Manual two-phone acceptance is still required before this is described as production ready.
- The backend tests for this change were written but not executed in the authoring environment; run them before merging.
