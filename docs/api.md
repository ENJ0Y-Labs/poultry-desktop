# API

The Spring Boot API is served under:

```
http://127.0.0.1:18942/api/v1
```

The default backend configuration binds to `127.0.0.1` (localhost) only in packaged and development workflows. Do not use `0.0.0.0` or a LAN interface for normal operation.

Controllers return successful responses in this shape:

```json
{"ok":true,"data":{}}
```

Errors use:

```json
{
  "ok": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message"
  }
}
```

Boundary validation errors use HTTP 400. Domain, authorization, conflict, storage and internal failures are mapped by the central exception handling layer without exposing stack traces, credentials or sensitive filesystem details.

## Health

- GET `/health`

Used by Electron during startup.

## Farm and houses

- GET `/farm`
- POST `/farm`
- PUT `/farm`
- GET `/farm/settings`
- PUT `/farm/settings`
- GET `/farm/houses`
- POST `/farm/houses`
- PUT `/farm/houses/{id}`
- GET/POST house-alias endpoints under the house-alias controller

## Batches and population

- GET `/batches`
- POST `/batches` (requires an `Idempotency-Key` header scoped to the farm; retries with the same key and identical payload return the original batch, while key reuse with a different payload returns HTTP 409. New clients send `purchaseCostRecorded`; when true, provide `purchaseCostMinor`, including `0` only for a genuine zero-cost purchase; when false, send `purchaseCostMinor: null` and no purchase record is created. Legacy requests with a cost remain treated as recorded purchases; omitting both mode and cost is rejected.)
- GET `/batches/{id}`
- POST `/batches/{id}/cancel` (requires `{ "reason": "..." }`; cancellation is allowed only when no dependent records exist, preserves the batch and audit history, and returns HTTP 409 when references block it)
- POST `/batches/{id}/sold`
- POST `/batches/{id}/reopen`
- GET `/batches/{id}/population`
- POST `/batches/{id}/mortality`
- POST `/batches/{id}/culling`
- POST `/batches/{id}/bird-sales`
- POST `/batches/{id}/transfers`
- GET `/batches/{id}/costs`
- POST `/batches/{id}/costs`

## Daily operations

- POST `/batches/{id}/daily-records` creates a day sheet or updates the existing batch/date sheet.
  - Send `notes: null` to preserve notes when editing water.
  - Send `waterContainers: null` to preserve water entries when editing notes.
  - Send a water-entry array to replace the day's water entries.
  - Concurrent creation attempts return a conflict that instructs the operator to reload.
- GET `/batches/{id}/daily-records`
- GET `/batches/{id}/daily-records/{date}`

## Feed

- GET `/feed/types`
- POST `/feed/types` accepts `applicableTypes`, a non-empty array containing any combination of `LAYER`, `BROILER`, and `TURKEY`. The response returns the same set. The legacy `applicableType` field remains accepted for older clients; legacy `BOTH` migrates to all three bird types. Feed identity is the normalized name plus normalized brand within a farm; different brands may share a name, but duplicate name/brand pairs return HTTP 409.
- PUT `/feed/types/{id}` updates product name, brand, package name and confirmed package weight on the existing feed type ID. It does not change unit or bird applicability and does not rewrite linked purchases, opening stock, usage or FIFO history. Leave unknown package weight as `null`.
- PUT `/feed/types/{id}/conversion` (body: `kgPerUnit`, positive number or `null` when unknown)
- POST `/feed/types/{id}/archive`
- POST `/feed/purchases`
- GET `/feed/purchases` returns the active farm's purchase history, newest first, including feed product, optional supplier, purchase date, quantity, unit and total cost.
- GET `/feed/purchases` returns the active farm's purchase history, newest first, including feed product, optional supplier, purchase date, quantity, unit and total cost.
- GET `/feed/inventory`
- POST `/feed/batches/{id}/usage`
- GET `/feed/batches/{id}/cost`

## Health management

- POST `/batches/{id}/health`
- GET `/batches/{id}/health`
- POST `/batches/{id}/drugs`
- GET `/batches/{id}/drugs`
- POST `/batches/{id}/vaccinations`
- GET `/batches/{id}/vaccinations`

## Layer eggs

- POST `/batches/{id}/eggs/collections`
- GET `/batches/{id}/eggs/collections`
- POST `/batches/{id}/eggs/sales`
- GET `/batches/{id}/eggs/sales`
- GET `/batches/{id}/eggs/inventory`

## Meat-bird production and sales

The existing `/broiler/` route namespace is shared by BROILER and TURKEY batches. Weight and bird-sale operations accept either type and reject LAYER batches.

- POST `/batches/{id}/broiler/weights`
- GET `/batches/{id}/broiler/weights`
- GET `/batches/{id}/broiler/growth`
- POST `/batches/{id}/broiler/sales`
- GET `/batches/{id}/broiler/sales`

Bird sales are separate append-only transactions. Each request records its business date, positive whole-bird quantity, positive price per bird, named customer, and calculated total. A sale may be partial; the batch remains ACTIVE while its calculated population is above zero and transitions to SOLD only when that population reaches zero. Quantities greater than the available population are rejected within the same transaction, so population events, type-specific sales, common sales, customer creation, pricing history, and audit records roll back together on failure.

The common `GET /sales` ledger accepts the optional `saleType` filter values `EGG`, `BROILER`, and `TURKEY`.

## Suppliers and customers

Suppliers:

- GET `/suppliers`
- POST `/suppliers`
- POST `/suppliers/{id}/archive`

Customers:

- GET `/customers`
- POST `/customers`
- PUT `/customers/{id}`

## Expenses

- GET `/expenses`
- POST `/expenses`

Configurable expense categories:

- GET `/expense-categories`
- POST `/expense-categories`
- POST `/expense-categories/{id}/archive`

## Inventory

- GET `/inventory/items`
- POST `/inventory/items/{id}/purchases` records a drug, vaccine or supply purchase atomically: one RECEIVE movement and one linked expense. The request accepts purchase date, positive quantity, total cost in minor units, optional active supplier, optional batch and notes. Feed purchases remain in the dedicated feed purchase workflow.
- POST `/inventory/items`
- POST `/inventory/items/{id}/archive`
- GET `/inventory/movements`
- POST `/inventory/items/{id}/movements`

## Pricing

- GET `/pricing/settings`
- PUT `/pricing/settings`
- GET `/pricing/batches/{id}`

## Dashboard and attention

- GET `/dashboard`
- GET `/attention`
- GET `/batches/{id}/dashboard`

Optional `asOf=YYYY-MM-DD` is supported where the service exposes historical calculations.

## Reports and exports

- GET `/reports/farm`
- GET `/reports/batches/{id}`
- GET `/reports/batches/compare?batchIds=id1&batchIds=id2&from=YYYY-MM-DD&to=YYYY-MM-DD` compares 2–8 unique batches over one inclusive reporting period.
- GET `/reports/farm.csv`
- GET `/reports/batches/{id}.csv`
- GET `/reports/farm.pdf`
- GET `/reports/batches/{id}.pdf`

Reports reuse the same backend calculation services used by dashboards. CSV and PDF are export representations of those report results. Report payloads include farm name, location, timezone, configured currency, application date format, generation timestamp, report title, and the selected as-of date; batch reports also include batch identity metadata. The JSON API keeps dates and integer minor-unit money in their normal API representation. Export formatting applies the configured date format and currency without changing API or stored values. The Reports UI supports farm-wide reports and batch-specific reports; the batch selector can be narrowed by house before choosing the exact batch to preview or export. PDF exports embed a locally installed Unicode font; font discovery supports Windows system/user fonts and common DejaVu Sans, Liberation Sans, and FreeSans directories on Linux and macOS.

## Audit

- GET `/audit?limit=100`

Audit history is read-only through the normal application API.

## Authentication and account

- POST `/auth/setup`
- POST `/auth/login`
- POST `/auth/logout`
- GET `/auth/status`
- GET `/auth/me`
- GET `/account`
- PUT `/account`

The desktop checks `/auth/status` before loading protected farm or account data. The status endpoint returns whether a valid session exists and whether the initial owner setup is still required; it does not expose account credentials or require authentication. If setup is required, the renderer creates the owner account and signs in. Otherwise it prompts the owner to sign in.

Production requires an authenticated owner session. Login accepts an optional `rememberMe` boolean (defaults to false). When false, the cookie is session-only and the server session expires after 12 hours. When true, the cookie has `Max-Age=2592000` (30 days) and the server session expires after 30 days. The UI warns users to enable this only on a trusted computer. Logout deletes the server-side session and clears the cookie.

The session cookie is always host-only, `HttpOnly`, and `Path=/`. Exact same-origin browser requests use `SameSite=Lax`; `Secure` is added when that same-origin request uses HTTPS. Packaged Electron (`Origin: null`) and the separate-origin browser-development workflow retain `SameSite=None; Secure` for their credentialed requests. Tokens are never stored in renderer storage. The app must use the loopback backend by default and must not weaken cookie or origin protections to support arbitrary remote origins. `/auth/me` returns HTTP 401 without an active session; use `/auth/status` to check session state without an expected authorization error. See [Session cookie policy](session-cookie-policy.md).

## Application and backup settings

- GET `/settings/application`
- PUT `/settings/application`
- GET `/settings/backup`
- PUT `/settings/backup`

Application settings include start page and date format. Supported start-page values are `dashboard`, `flocks`, `daily-work`, `feed-stock`, `health`, `production`, `sales-money`, `reports`, and `settings`. Any other value is rejected with HTTP 400. Backup settings include automatic-backup state, directory and interval.

## Backup

- POST `/backup`
- POST `/backup/validate`

The desktop restore replacement itself is deliberately not exposed as a renderer-controlled arbitrary file API. Electron owns the native restore workflow.

## Renderer API client

The renderer's API wrapper is:

```
app/renderer/src/services/api.js
```

It sends credentials with requests, translates failed responses into `ApiError`, and keeps the renderer independent from backend implementation details.


## Authentication identifiers

- Owner setup accepts a unique username (3–32 characters: letters, numbers, dots, underscores, or hyphens) and an optional email address.
- Usernames are trimmed and stored in lowercase. Comparisons are case-insensitive.
- Login accepts either a username or an existing email address. Existing email-based accounts remain valid after migration.
- Email addresses remain optional account contact information; no email-based password recovery flow is currently provided.
- Account updates validate username uniqueness and optional email format. Username/email uniqueness conflicts return HTTP 409.
- Login rate limiting is keyed by client address and the normalized identifier, so changing username casing does not reset the failure counter.
- Migration V22 preserves existing account IDs, password hashes, email addresses, and sessions. Existing accounts receive a generated username of the form `owner-N` (a deterministic sequence ordered by account ID); owners can change it in Account settings after signing in.
