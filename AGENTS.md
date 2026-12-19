# AGENTS.md — Poultry Management Desktop

Instructions for AI coding agents and humans working in this repository. Read this file and `docs/` before changing anything. If code, conventions, commands, or domain rules change, update this file and the relevant documentation in the same change.

## 1. Product

A **local-first poultry farm management system for layer, broiler, and turkey farms**, delivered as a Windows Electron desktop app and usable fully offline.

Core loop:

**record what happened → calculate what is happening → show what needs attention → produce reports.**

Priority order:

1. Correct records and calculations
2. Never lose data
3. Fast, simple data entry for farm workers
4. Clear batch-level and farm-level visibility
5. Dashboard polish

A boring screen with correct poultry numbers beats a beautiful dashboard showing agricultural fiction.

**Current stage: 17 — Independent Turkey support.**

Stage 8 feed management is implemented. Stage 9 daily farm operations is implemented. Stage 10 health management is implemented. Stage 11 added Layer-only egg production, egg inventory, cracked-egg history, configurable crate conversion, and egg sales. Stage 12 adds Broiler-only weight records, growth calculations, backend-owned FCR, bird sales, and automatic SOLD lifecycle locking. Stage 13 adds cost-based Broiler pricing, configurable target margin, working/latest margin, and audited below-target sale confirmation. Stage 14 adds a simple farm/batch expense ledger. Stage 15 adds reusable customers and a common sales ledger while preserving Layer egg and Broiler bird sale behavior. Stage 16 adds a transaction-based inventory system for drugs, vaccines, and farm supplies, while the existing feed subsystem remains authoritative for feed stock and FIFO costing. Feed definitions may include brand, package name, and confirmed package weight in kilograms; unknown weights must remain unset. Feed product identity is the normalized feed name plus normalized brand within a farm, so the same name under different brands is allowed while duplicate name/brand pairs are rejected. Identity edits update the existing feed type ID and must not rewrite purchases, opening stock, usage, expenses, FIFO history, unit, or applicability. Historical feed CSV rows must include feed_type_brand when the name is ambiguous. Feed quantities continue to use the existing precision-safe FIFO ledger; do not infer package weights or applicability from product names.

Do not build later-stage features unless the owner explicitly changes the stage.

### Branding

The product is branded **Pomas** (egg-and-M logo). The root `package.json` version is the authoritative desktop application release version. Electron exposes `app.getVersion()` and the actual `process.arch` through the narrow preload IPC bridge; architecture is runtime metadata only and must never be rendered as product/version text. Do not hardcode release versions in UI components. Windows packages explicitly target x64 and use `POMAS-v<version>-Setup-x64.exe`. Keep the backend Maven artifact version independent from the desktop release version. Packaged Windows metadata uses the existing `Grantino Farms` product identity. Logo sources: `build/icon.ico` and `build/icon.png` (installer/executable), `app/assets/icon.png` (window icon), `app/renderer/src/assets/pomas-logo.png` (sidebar mark).

The installer ID (`appId`), repository name, Java packages, and database file name are intentionally unchanged. Packaged builds pin Electron's `userData` to the folder `%APPDATA%/Poultry Farm Manager` (see `app/main/main.js`) so installs created before the rename keep finding their data. Do not remove that pin without a data-migration plan.


## 2. Non-negotiables

1. Derived state is calculated, never manually stored or maintained.
2. Each formula has exactly one implementation in the shared domain/calculation layer and is tested.
3. Money is integer minor units. Never use floating-point money. In the renderer, format every user-visible monetary amount with `app/renderer/src/utils/money.js`; never display raw minor-unit fields. See `docs/money-display.md`.
4. Transactions are voided, not deleted. Important changes are audited.
5. The Electron renderer has no Node.js, filesystem, or database access.
6. Electron IPC validates every input.
7. The Spring Boot backend validates every request at the API boundary.
8. The Electron app communicates with Spring Boot through a REST API. Do not introduce a second backend API style.
9. Backups use SQLite `backup` functionality or `VACUUM INTO`, never a raw copy of a live DB.
10. The application must remain fully usable without internet access.
11. No telemetry, cloud dependency, CDN assets, or third-party network service in normal operation.
12. Never edit a shipped migration. Add a new migration. Supplier contact numbers use the ordered `supplier_phone_numbers` table; preserve the legacy `suppliers.phone` primary-number field for API compatibility and migrate existing values without loss.
13. Keep the saved start-page allow-list aligned across Settings UI, backend request validation, SQLite CHECK constraints, and start-page fallback routing: `dashboard`, `flocks`, `daily-work`, `feed-stock`, `health`, `production`, `sales-money`, `reports`, `settings`. Import / Export is a routable top-level destination but is intentionally not selectable as the saved start page.
14. Never weaken/delete a test to make it pass.
15. Do not introduce TypeScript into the frontend. The frontend is React + JavaScript.
16. Never commit `*.db`, `*.db-wal`, `*.db-shm`, backups, or real farm data.
17. Keep one local farm data model. Do not unnecessarily split the farm into separate databases/accounts.
18. First-run setup creates the initial ADMINISTRATOR account. Operational access is assigned through the `user_roles` table with WORKER, ADMINISTRATOR, MANAGER (legacy reviewer role), and VIEWER roles; backend services and the authenticated request filter enforce permissions. Existing OWNER accounts migrate to ADMINISTRATOR. VIEWER is read-only. Workers may create and edit only their own daily-record row on the current Africa/Lagos date; ownership is persisted and survives reconnects.
19. Opening a new batch creates a new permanent batch record. It does not overwrite an old batch. Every batch-create request from the renderer must carry a stable Idempotency-Key; the backend persists the request result per farm and returns the original batch on a same-key/same-payload retry. Never use a broad content-based duplicate rule.
20. The broiler terminal status is **SOLD**, not COMPLETED. **CANCELLED** is reserved for an accidental batch with no dependent operational/financial references; cancellation requires a reason, explicit confirmation, and an atomic audit event. Cancelled rows are retained and excluded from active operations, totals, occupancy, and active selectors.
21. Reopening a SOLD batch is an exceptional, audited action and requires a reason.
22. Posted farm transactions are corrected by an audited reversal plus a separate replacement, never by editing or deleting the original. Corrections must be atomic, reasoned, actor-attributed, and validated against later dependent records. Preserve FIFO feed costing, bird-cost allocation, bird populations, egg balances, common sales rows, and generated expenses. See `docs/decisions/2026-10-26-auditable-transaction-corrections.md`.

## 3. Stack

| Concern | Choice |
|---|---|
| Desktop shell | Electron |
| Frontend | React + JavaScript |
| Frontend modules | JavaScript/JSX |
| Backend | Java + Spring Boot |
| Backend API | Spring Boot REST API |
| Database | SQLite for local-first operation |
| Database access | Spring JDBC / repository layer |
| Schema migrations | Flyway |
| Validation | Jakarta Bean Validation |
| Serialization | Jackson |
| Frontend charts | Recharts |
| Frontend tests | Vitest |
| Backend tests | JUnit 5 + Spring Boot Test |
| Desktop build | electron-vite + electron-builder |
| Frontend package manager | npm |
| Java build | Maven |

### Stack rules

- Do not add Flask.
- Do not add Express.
- Do not add TypeScript to the frontend.
- Do not add another backend framework.
- Do not add an ORM such as Hibernate/JPA unless the owner explicitly approves it.
- Do not add cloud services, telemetry, or another server/process without owner approval.
- Spring Boot is the backend source of truth for business rules and persistence.
- React is responsible for presentation, interaction, and display-level analytics derivations from raw backend aggregates. Spring Boot remains authoritative for transactional domain rules, validation, persistence, audit, and persisted business calculations. Renderer-derived reporting values are presentation-only and must never be stored or used to bypass backend validation.
- Keep the backend capable of running locally on the same PC as the Electron application.
- Prefer a packaged/local Spring Boot process launched and supervised by Electron for the desktop distribution.
- The jlink runtime shipped with the desktop app must include `java.desktop` and the backend's required modules; `package:verify` checks the generated runtime before packaging.
- The user must not need to install or manually operate Java/Spring Boot separately in the production desktop app.
- Development may run Electron and Spring Boot as separate processes.

## 4. Architecture

The system has three application layers:

**Electron → React renderer → REST API → Spring Boot → SQLite**

### Electron

Electron owns:
- application lifecycle
- starting/stopping the local Spring Boot process
- desktop/window security
- native filesystem operations needed by the desktop shell
- backup/restore file selection where appropriate
- printing/export integration where appropriate
- secure IPC between Electron main and renderer

### React renderer

React owns:
- screens
- forms
- tables
- navigation, using the dependency-free hash routes documented in `docs/frontend-navigation.md`
- loading/error states
- keyboard-first interaction
- displaying values returned by the backend

Use normal JavaScript and JSX files. Do not create `.ts` or `.tsx` frontend source files.

React must not:
- connect directly to SQLite
- access Node.js APIs
- implement authoritative farm calculations
- mutate database files
- bypass the Spring Boot API

For chart selection, data-source constraints, aggregation, units, legend colour uniqueness, and empty states, follow `docs/charting-and-analytics.md`. Every legend item in a chart must have a distinct colour; dynamic series must generate additional hues rather than cycle a fixed palette. Charts are display-only; do not duplicate authoritative backend calculations in the renderer.

### Spring Boot

Spring Boot owns:
- REST API
- request validation
- authentication/session state
- authorization
- services/use cases
- business rules
- domain calculations
- transaction boundaries
- audit writes
- repositories
- SQL/database access
- migrations
- backup coordination
- farm/batch invariants

Recommended package structure:

`backend/src/main/java/.../`

- `config/`
- `controller/`
- `dto/`
- `service/`
- `domain/`
- `repository/`
- `validation/`
- `audit/`
- `exception/`

Keep controllers thin. Business logic belongs in services/domain code. Repositories contain persistence logic.

### API flow

**React → API client → local Spring Boot REST endpoint → Controller → Service → Repository → SQLite**

The renderer must never bypass the API.

API responses should use a consistent envelope where useful:

`{ ok: true, data: ... }`

or

`{ ok: false, error: { code, message, details? } }`

Do not expose raw SQL/database exceptions to the UI.

## House classification and occupancy

Every house has an explicit `houseType` of `PERMANENT` or `TEMPORARY`. Never derive house type from a code prefix. V28 uses `PERMANENT` as a deliberate legacy-row default so existing installations migrate safely; administrators must reclassify any legacy temporary houses after upgrade. New house creation requires an explicit type. House occupancy is derived from the existence of at least one `ACTIVE` batch assigned to that house; SOLD/CLOSED/ARCHIVED/CANCELLED batches do not occupy it. Houses can be reused after their prior batch is no longer active. Farm dashboard fields are `totalHouses`, `permanentHouses`, `temporaryHouses`, `occupiedHouses`, and `emptyHouses`, counting ACTIVE houses only. See `docs/database-schema.md`.

## Estimated and verified bird population

Every batch has a population_count_status of ESTIMATED or VERIFIED. Default new and migrated batch counts to ESTIMATED; never imply a physical count was performed when it was not. Initial population is immutable and remains the starting baseline. Calculated population is initial birds plus/minus dated mortality, culling, sales, transfers, and signed physical-count adjustment events. An adjustment is not mortality, culling, or a sale and must never fabricate those records.

Physical count adjustments are append-only records containing the previous calculated count, physically counted quantity, signed difference, effective date, required reason, authenticated owner user ID, and server-generated UTC timestamp. Validate the entire later population history before accepting a backdated adjustment; reject it if any later event would make population negative. A successful physical count adjustment marks the batch VERIFIED. Administrators can explicitly mark a batch ESTIMATED again with a required reason and audit event. Population adjustments change live quantity without creating a new purchase cost or a mortality/culling cost allocation. Existing carried bird cost remains with the batch and its per-bird average is recalculated against the reconciled population. Farm dashboards and reports must expose estimated batch/bird totals so provisional populations are not presented as verified facts. Transfers remain paired source/target events and must not change the farm-wide total. Mortality, culling, sales, and both sides of a transfer must be dated on or after the relevant batch placement date. As-of population before placement is zero, while the immutable initial count remains the batch baseline. Farm dashboard population totals must exclude batches whose placement date is after the selected date. See docs/decisions/2026-11-06-estimated-population-adjustments.md and docs/database-schema.md.

## Egg collection entry (Issue #410)

- The Production egg-collection form accepts good crates + good loose eggs and cracked crates + cracked loose eggs, using the farm's configured default crate size. Loose quantities must be whole, non-negative, and smaller than one crate.
- Convert each category to individual eggs before calling the existing egg collection API. Keep the backend request, SQLite columns, inventory ledger, HDP calculations, CSV imports, reports, and historical records in individual eggs; do not add crate-based persisted quantities or a migration for this UI change.
- Preserve local recovery drafts created before this form change by converting their existing raw good/cracked egg counts into crate/loose values when restored.
- Test conversion with default and non-default crate sizes, zero and exact-crate quantities, invalid loose quantities, integer limits, and legacy draft restoration. See docs/decisions/2026-10-02-layer-egg-management.md.

## Egg quantity display contract

- Keep egg quantities stored and calculated as individual eggs in the backend, inventory ledger, imports, and chart data.
- In user-facing egg collection history, egg inventory balances, flock dashboards, batch reports, and comparison tables, format good, cracked, total, remaining, and sold quantities using the farm's configured crate size as `X crates / Y loose eggs`. Do not silently assume a 30-egg crate.
- When crate size is unavailable or invalid, fall back to an explicit individual-egg quantity. Never format missing values as zero.
- Charts whose numeric calculations depend on individual eggs may retain the individual-egg axis unit; make that unit clear. This is a presentation-only distinction and must not alter HDP or inventory calculations.

## Turkey reporting contract

Turkey is an independent `TURKEY` batch type, not a Broiler subtype. Farm dashboard totals must expose `turkeyBirds` separately from `broilerBirds` and `layerBirds`. Farm reports must keep `broilerGrowth` BROILER-only and expose `turkeyGrowth` for TURKEY-only results; `meatBirdGrowth` is the explicitly combined BROILER + TURKEY view. Turkey uses the shared meat-bird weight/growth and bird-sale services, but egg collection remains LAYER-only and must be rejected by backend validation. See `docs/decisions/2026-11-06-independent-turkey-reporting.md`.

## Historical health, drug, and vaccination CSV import

Health-history CSV imports use the dedicated `HealthHistoryCsvImportService` and the existing `HealthManagementService` for every write. Keep preview read-only, normalize header BOM/case/spacing on both renderer and backend, reject malformed rows and non-ISO dates with row-level validation errors, and validate the full file before any write. Confirmed imports run in one transaction so health/drug/vaccination records, generated drug expenses, and audit entries roll back together. Preserve exact-duplicate skip behavior and never write directly to these tables from the importer. See `docs/csv-bulk-import.md`.

The Health page owns one selected batch context shared by its Health records, Drugs & treatments, and Vaccination tabs. Keep this selector outside record-entry modals; changing a modal's batch only changes the target of that new record. When Health opens without a valid selected batch, prefer the app-wide selected batch if it exists, otherwise the first ACTIVE batch, otherwise the first available historical batch. Then load all three histories automatically; reload them whenever the shared batch changes. Clear all three previous result sets together as soon as a reload starts so rows from the previous batch are never shown under the new batch selector, and expose the shared loading state on all three tables. Ignore stale responses when users switch batches quickly, and refresh all three selected histories after a successful health-history CSV import while Health is open. Health is unmounted while another page is active; in that case, its next navigation must load the latest records for the retained/resolved batch. Historical batches remain selectable for viewing existing records.

## Historical production CSV import

The Import / Export screen supports versioned CSV imports for layer egg collections (`egg-collections`) and broiler weight records (`broiler-weights`) for existing ACTIVE batches. Batch references use human-readable batch codes. Egg imports must use LAYER batches and preserve good/cracked separation; weight imports must use BROILER batches and store sample count plus total sample weight in kilograms. All writes go through `EggManagementService` or `BroilerProductionService` in a single transaction so existing validation and audit behavior remain authoritative. Do not import derived averages, growth, sellable cracked eggs, or synthetic zero records for missing dates. See `docs/csv-bulk-import.md`.

## Reusable record-table filters

- Keep record-table search and applicable date, batch, house, and status criteria in the shared `DataTable` pattern. Criteria intersect (AND), date boundaries are inclusive, active criteria are removable, and Clear all resets every criterion.
- Filter state is a local renderer preference keyed by table identity; it must not mutate records or issue write requests. Empty filtered results must remain distinct from empty source data and API failures.
- Client-side filtering may only claim to search rows already loaded. Do not silently fetch unbounded collections. Add bounded backend pagination/filter parameters before claiming complete search over large datasets.

## Desktop renderer width

- Pomas is a desktop-first Windows application. The Electron desktop window retains a supported minimum size of 1100×650 CSS pixels and must keep its renderer canvas at least 1100px wide. The production same-origin browser workspace additionally supports authenticated WORKER sessions on phones from 320px wide, using a dedicated Worker-only navigation and layout. Do not apply phone shell transformations to MANAGER or ADMINISTRATOR sessions, and do not expose farm-management pages to Workers. See `docs/responsive-layout-audit.md`.

## Toast notifications

Use the single app-wide React `ToastProvider` mounted in `app/renderer/src/main.jsx` and its `useToast()` API for routine success, warning, informational, and non-blocking error feedback. Do not create page-local toast providers or restore page-local success banners. Keep field validation inline and destructive confirmations / decisions in dialogs. Never display raw SQL, stack traces, filesystem paths, or raw backend exceptions. Follow `docs/toast-notifications.md` for API, accessibility, placement, and verification requirements.

## 5. Electron security

Use:

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true` where compatible with the application
- narrow typed `contextBridge`
- a sender-validated `app:quit` operation for the custom Windows application menu; native window controls use Electron's title-bar overlay
- no direct `ipcRenderer` exposure
- no direct `fs` exposure
- strict CSP: packaged renderer allows bundled same-origin resources and the local API only on `127.0.0.1` using a dynamic port; development-only Vite HMR sources are injected only in serve mode and must never ship
- controlled navigation
- controlled window creation

The renderer communicates with the backend through the application's API client.

Spring Boot should bind only to localhost for the local desktop deployment.

Do not expose the local API to the LAN except through the opt-in, host-controlled LAN mode defined in "Secure opt-in LAN access (Issue #314)" below. Never bind a wildcard address or expose it beyond a trusted private network.

## 6. Backend lifecycle

Electron is the desktop orchestrator.

Development:

- start Spring Boot locally
- start Electron/React locally, or use the documented browser-only Vite workflow (`npm run dev:browser:all`)
- Electron selects an available loopback port for the packaged backend, passes a per-launch instance ID to Spring Boot, and accepts readiness only when the health response echoes that ID
- Electron exposes the selected backend URL through the validated `backend:base-url` IPC handler; the desktop renderer must use that IPC instead of a hardcoded port
- the datasource URL must be derived from `poultry.database-path`; never hardcode a developer-specific database path
- Spring Boot file logs go to `logs/backend.log`; Electron-captured process stdout/stderr and startup diagnostics go to `logs/backend-process.log`

Production:

1. Electron starts.
2. Electron starts the packaged Spring Boot backend.
3. Spring Boot starts and validates the local database.
4. Electron waits for a health/readiness endpoint.
5. Electron opens the main window only when the backend is ready.
6. Electron owns backend shutdown when the application exits.
7. Backend failures must produce a clear application error rather than a blank UI.

The backend must expose a lightweight local health/readiness endpoint for Electron startup checks.

The health endpoint must not expose sensitive farm data.

## 7. Farm and batch model

Hierarchy:

**Farm → House/Pen → Batch/Flock → records**

Every batch has:
- unique human-readable code
- type: LAYER, BROILER, or TURKEY
- placement/opening date
- initial bird count
- house/pen
- supplier/source where applicable
- original bird purchase cost in integer minor units when recorded; otherwise explicitly unknown
- status
- audit history

Examples:
- `L-2026-001`
- `B-2026-003`

Generate batch codes inside the creation transaction.

Use one capability function, `flockCapabilities(type)`, to decide which modules exist. Do not scatter type checks across the codebase.

Every batch:
- Overview
- Daily Records
- Feed
- Mortality
- Culling
- Health
- Drugs/Vaccination
- Sales
- Expenses
- Reports

Layers additionally:
- Egg Production
- Egg Quality
- Egg Inventory

Broilers and turkeys additionally:
- Weight
- Growth
- FCR
- Bird Sales
- SOLD lifecycle

Stage 12 Broiler rules:
- Weight records are Broiler-only and store sample quantity plus total sample weight in kilograms.
- Average weight is calculated as total sample weight divided by sampled birds.
- Growth is calculated from ordered weight records; the first recorded average weight is the baseline for the batch growth series.
- FCR is calculated only by Spring Boot: feed consumed in kilograms divided by live-weight gain in kilograms. Frontend code must display the backend result and never calculate FCR.
- FCR uses feed consumed in kilograms divided by live-weight gain in kilograms. Each feed type has a nullable `kg_per_unit`; kg uses 1, while non-kg units require an explicit positive conversion. If any feed usage in the batch has an unknown conversion, converted feed kilograms and FCR are undefined (`null`, displayed as —). Never guess a bag size. Conversion changes are audited and affect interpretation of historical feed usage for FCR, while original feed quantities and FIFO costs remain unchanged.
- Bird sales are recorded separately from mortality/culling and create SOLD population events.
- A Broiler becomes SOLD automatically when a bird sale leaves zero live birds as of the current farm date. SOLD batches reject ordinary production/population writes.
- Weight and sales records cannot be dated before batch placement.

## 8. Batch lifecycle

Broiler batches become **SOLD when all birds have been sold**.

Do not call this COMPLETED.

A SOLD batch is normally locked against ordinary writes.

If a correction is necessary, explicitly reopen it and audit:
- who reopened it
- when
- why
- what changed

Examples of reasons:
- accidental sale entry
- missing transaction
- wrong bird count
- data-entry error

The audit reason is part of the permanent history.

## 9. Bird population

The database stores events/transactions. The application calculates state.

Never store `current_birds`.

Current birds as of a date:

`placed - mortality - culling - sold + transfers_in - transfers_out`

Validate the running balance on every affected date, not only the final total. A back-dated mortality must not make a later transaction invalid.

Sales reduce live birds but are not mortality.

Every historical metric accepts an `asOf` date.

Undefined calculations return `null` and the UI displays **—**, never `0`, `NaN`, or `Infinity`.

## 10. Dashboards

There are two dashboard levels.

### Main farm dashboard

The first page is a complete farm-wide summary.

It should show, where data exists:
- current total birds
- current layers
- current broilers
- mortality
- feed information
- eggs
- current income/revenue
- expenses
- profit
- active batches
- relevant inventory/stock
- other tested farm KPIs

Every figure must come from an authoritative Spring Boot service or tested domain calculation.

### Batch dashboard

Every batch has its own smaller dashboard containing only that batch's data:
- initial birds
- current birds
- mortality
- culling
- sold birds
- feed used
- feed cost
- expenses
- revenue
- profit
- production
- relevant layer/broiler metrics
- status
- attention items

**Batch report = one batch. Farm report = all relevant batches/farm records combined.**

Never duplicate calculation logic between the two.

## 11. Daily records

When a new batch is opened, preserve its opening information as historical data.

Operational records belong to the relevant batch.

Correct mistakes by editing/voiding the underlying record and auditing the change. Never overwrite a calculated total.

Business dates use `YYYY-MM-DD` in farm-local time. UTC ISO timestamps are used for technical timestamps.

Do not parse business dates as UTC instants. Use `LocalDate` in Java for farm business dates.

## 12. Feed and inventory

Feed is purchased in the units actually used by the farm, including bags/kg. The purchase records:
- quantity
- purchase date
- supplier
- original purchase price
- available quantity

If 50 bags cost ₦500,000:
- inventory receives 50 bags
- the purchase expense/cost is ₦500,000
- later consumption of 20 bags is an allocation, **not another ₦200,000 expense**

When feed is opened/used, record:
- feed lot/type
- batch
- quantity used
- date

### FIFO

Feed cost allocation is **FIFO: first in, first out**.

Oldest available feed is consumed first.

Each purchase remembers its original price.

Example:
- 20 bags × ₦8,000
- 30 bags × ₦10,000
- batch uses 25 bags

Allocated cost:
- 20 × ₦8,000
- 5 × ₦10,000

Do not replace historical purchase prices with current prices.

### Cost follows birds

The cost of feed and other attributable bird costs must be carried by the birds.

If five birds each carry ₦100 and four are sold, the remaining bird keeps its remaining attributable cost.

If the remaining bird later receives ₦200 of additional attributable feed cost, that bird's carried cost becomes ₦300.

The general algorithm must:
1. identify the cost carried by available/live birds
2. allocate cost to birds sold/lost as required
3. leave the remaining cost with the remaining population
4. add later attributable costs to the remaining population
5. remain explainable and deterministic

A sold bird must carry its attributable cost. Otherwise profit is meaningless.

Example: a bird sold for ₦900 with ₦700 attributable cost produces ₦200 before other applicable expenses.

Mortality and culling must also be handled by an explicit tested cost-allocation rule. Do not silently delete their cost.


### Cost accounting

Money is always stored and calculated in integer minor units. For NGN, ₦500 is 50,000 kobo.

When actual purchase information is available, record the original bird purchase cost in integer minor units and preserve it in both the batch opening data and `bird_purchases` history. For existing stock with an unknown/unrecorded cost, keep `batches.original_purchase_cost_minor` NULL and create no `bird_purchases` row. NULL means unknown; zero means a genuine recorded zero-cost purchase. Never substitute zero for an unknown cost. Cost-derived values and margins remain unavailable when the initial cost is unknown. Population records remain available, but transferring birds from an unknown-cost batch is rejected because the carried cost cannot be determined.

Bird cost uses a deterministic weighted-average carried-cost pool:
1. start with the batch purchase cost
2. apply dated attributable cost additions before population changes on that business date
3. when birds leave through sale, mortality, culling, or transfer-out, allocate the current carried pool proportionally to the birds leaving
4. subtract that attributable cost from the carried pool
5. when birds transfer in, their calculated source cost is added to the target cost pool
6. any remainder stays with the remaining birds

All arithmetic is integer-only. If a proportional allocation is not an exact number of minor units, the integer quotient is used and the remaining minor-unit balance stays with the remaining birds. If all remaining birds leave, the entire remaining cost is allocated so no kobo disappears.

Additional attributable costs are recorded as dated cost events. The cost engine is historical: an `asOf` date includes only cost and population events on or before that date.

### Financial aggregation rules

- Read original bird acquisition cost from `batches.original_purchase_cost_minor` exactly once. `bird_purchases` is the purchase-history mirror and must not be added to the same total.
- Batch financial totals include original bird acquisition, batch-linked expenses, non-feed attributable bird-cost additions, FIFO feed consumption cost, and net transfer cost (transfer-in less allocated transfer-out).
- Farm financial totals include farm and batch expense-ledger entries, original bird acquisition costs, and non-feed attributable bird-cost additions. A feed purchase creates one farm-level `FEED_PURCHASE` expense; FIFO feed consumption is attributed to batches but must not be added again to farm expenses.
- Farm-level inventory purchase expenses remain the recognized purchase cost. Exclude a batch-linked expense from financial totals only when a corresponding posted inventory purchase expense exists and date, amount, and a unique high-confidence normalized item-name match identify the same purchase. Preserve the original expense row; do not delete or rewrite it.
- Transfers move attributable cost between batches. Include transfer-in and subtract allocated transfer-out in batch totals; do not add either side again to farm-wide costs.
- Unknown original acquisition or feed cost must not be silently treated as zero. Return the known subtotal separately, mark the total incomplete, and leave profit unavailable.
- Dashboard, batch reports, farm reports, and comparison metrics must consume the same backend financial summaries. Period acquisition cost is recognized on the batch placement date; period feed cost is batch-attributed FIFO cost, while farm period expenses retain the single purchase expense.

## 13. Water containers

Water consumption does not need fake precision.

The configurable part is the water-container size. The farm can define sizes such as 25 and 75 units, and record the number of containers rather than pretending exact water volume was measured.

## 14. Egg management

Store egg quantities internally as **individual eggs**.

For operator convenience, the UI may accept:
- loose eggs
- crates
- combinations of crates and loose eggs

Default crate/tray size is **30 eggs**, but it is configurable in Settings.

### Collection

Record separately:
- good eggs
- cracked eggs

Total collected can be derived as:

`good + cracked`

### Cracked eggs

Cracked eggs cannot be sold.

Keep them in the historical record. Do not force them into the sellable balance.

Track:
- good collected
- cracked collected
- good sold
- good remaining

It is valid for good remaining to be zero while cracked eggs remain recorded.

### Egg sales

Eggs are sold by crate, including half crates.

Examples:
- 1 crate
- 0.5 crate
- 2.5 crates

Store/normalize the underlying quantity as individual eggs using the configured crate size.

For a sale, record:
- crates/quantity sold
- price per crate
- sale total

No unnecessary egg-size field is required for the current system.

## 15. Drugs and health costs

Health, drug, and vaccination records are batch-scoped operational history.

Health records store:
- date
- condition/problem
- description
- action

Drug records store:
- drug
- quantity
- date
- batch
- cost in integer minor units
- reason

Every drug record creates exactly one shared expense with category **DRUGS**. Drug usage does not create a second expense.

Vaccination records store:
- vaccine
- date
- batch
- dose
- quantity
- notes

Health and vaccination remain operationally separate. Vaccines do not create an expense automatically because the current requirement does not attach a cost to vaccination records.

## 16. Expense system

The initial expense system is deliberately simple.

Each expense records:
- business date
- description
- amount in integer minor currency units
- category
- optional batch association

An expense with no batch association is a farm-level expense.

The initial categories are:
- `FEED`
- `DRUGS`
- `OTHER`

Drug records continue to create their own shared `DRUGS` expense automatically. Feed purchases continue to create their own `FEED` expense automatically.

Do not add a large category taxonomy yet. Electricity, transport, equipment, repairs, and similar costs remain represented by `OTHER` until the owner explicitly expands the category model.

Expenses are historical financial records. Do not hard-delete them.

## 17. Customers and sales

Customers are farm-scoped reference records with:
- name
- optional phone
- optional notes

Customers are retained because sales are historical records. Do not hard-delete a customer that may be referenced by a sale.

The common `sales` ledger is the commercial history shared by Layer and Broiler sales. It records:
- sale date
- customer
- batch
- sale type
- quantity
- unit
- unit price in integer minor units
- total amount in integer minor units
- reference to the type-specific sale record

The type-specific sale tables remain authoritative for production behavior:
- Layer sales remain egg sales using configured crate conversion and good-egg inventory validation.
- Broiler sales remain bird sales using population reduction, cost-based pricing, below-target confirmation, and SOLD lifecycle rules.

The common ledger must be written in the same transaction as its type-specific sale. It is a shared commercial view of the sale, not a second source of truth for production calculations.

For common sales:
- Layer egg sales use `CRATE` as the commercial unit and preserve the exact crate quantity.
- Broiler bird sales use `BIRD` as the commercial unit and use integer bird quantity.

Existing egg and bird sales are backfilled into customers and the common sales ledger by the Stage 15 migration.

External FEED sales are also included in the shared sales read model, but their authoritative transaction is `feed_sales`, not the batch-required `sales` table. A FEED sale has no batch association and must not be attributed to flock revenue or production margins. It reduces the same feed FIFO stock pool as internal usage, records sale revenue, and creates neither a FEED purchase expense nor a batch bird-cost event. Store immutable lot allocations and preserve unknown opening-stock costs as NULL. A sale cannot be backdated before the latest effective usage or sale, and it consumes only lots available on its business date. Reversed feed sales remain visible in history but are excluded from effective revenue, customer spend totals, and FIFO stock calculations. Require a reason and append-only `FEED_SALE` transaction reversal plus audit event. Only reverse a sale when no later active feed usage or sale depends on its allocation; correct dependent movements first. Do not add payment status, credit balances, or receipts.

## 18. Inventory management

Inventory is transaction-based. Never store a mutable stock balance.

Stage 16 tracks:
- drugs
- vaccines
- farm supplies

Each inventory item has a farm-scoped name, category, unit, reorder level, and active/archived status.

Each inventory movement records:
- business date
- positive quantity
- movement type
- reason
- source
- optional batch association

Supported movement types:
- RECEIVE
- ISSUE
- ADJUST_IN
- ADJUST_OUT
- WASTE

Stock is calculated as receipts and positive adjustments minus issues, negative adjustments, and waste. Stock cannot become negative.

Feed remains under the existing feed subsystem because feed inventory is coupled to FIFO purchase lots, feed consumption, and bird-cost allocation. Feed usage now also stores a movement reason; older feed rows may have a null reason for historical compatibility.

Inventory records are not hard-deleted. Items are archived. Movements are append-only.

## 19. Suppliers and bird purchase history

Supplier records are important for tracing purchases.

For broilers, preserve:
- supplier/source
- purchase date
- purchase quantity
- original cost per bird
- original total purchase cost

Historical purchase price must remain attached to the original purchase/batch data.

Do not silently replace it with today's price.

## 19. Broiler pricing and target margin

Broiler pricing must be calculatable from actual bird costs.

The target margin is:
- configurable
- initially `null`
- not hard-coded

The latest relevant pricing/sales record becomes the basis for subsequent pricing calculations.

If a sale achieves a margin above the configured target, the working/latest margin reference may increase based on the actual result.

If a new sale is below the configured target, do not silently lower the target. Ask for confirmation before changing it.

Changes to target/working margin are audited.

If a recalculation is triggered by a new cost, bird count, feed allocation, or sale, calculate again from the underlying records rather than editing a stored derived price.

## 20. Money

Money is integer minor units. Never use JS or Java floating-point types for money.

Use integer minor units for persistence and API DTOs. In Java, prefer `long` for monetary minor units.

Revenue:

`quantity × unit_price`

Profit:

`revenue - attributable costs - expenses`

Round only at the appropriate line-total boundary.

Profit must account for the attributable cost of sold birds/eggs and relevant expenses.

## 21. Core calculations

All formulas live once in the shared domain/calculation layer, preferably under the Spring Boot domain package.

They are pure, tested, and reused by dashboards, reports, and exports.

Required formulas include:

| Metric | Definition |
|---|---|
| Current birds | placed − mortality − culling − sold + transfers in − transfers out |
| HDP % | eggs produced ÷ live hens × 100 |
| Livability % | living birds after mortality/culling ÷ placed × 100 |
| FCR | feed consumed ÷ live weight gain |
| Revenue | quantity × unit price |
| Profit | revenue − attributable costs − expenses |

FCR's exact production basis must be documented before implementation if it affects schema semantics.

Round for presentation only.

The frontend must never become a second source of truth for these calculations.

## 22. API design

Use REST endpoints under a versioned API prefix such as `/api/v1`.

Keep endpoint naming resource-oriented.

Examples:
- `GET /api/v1/farm/dashboard`
- `GET /api/v1/batches`
- `POST /api/v1/batches`
- `GET /api/v1/batches/{id}`
- `GET /api/v1/batches/{id}/dashboard`
- `POST /api/v1/batches/{id}/mortality`
- `POST /api/v1/batches/{id}/feed-usage`
- `POST /api/v1/batches/{id}/eggs`
- `POST /api/v1/batches/{id}/sales`

Do not make controllers responsible for SQL or domain calculations.

Validate DTOs at the controller boundary using Jakarta Bean Validation.

For complex business rules, validate again in the service/domain layer.

Use explicit DTOs. Do not expose database entities directly as public API contracts.

API error responses must be stable, user-safe, and actionable.

## 23. Authentication and user model

First-run setup creates the initial ADMINISTRATOR account. The operational roles are WORKER, ADMINISTRATOR, and MANAGER. Existing OWNER accounts are migrated to ADMINISTRATOR through `user_roles`; do not edit the legacy `users.role` migration/schema as a shortcut.

The backend owns authentication and authorization.

Do not trust a user ID supplied by the renderer when determining the acting user.

If authentication is session-based, keep session state server-side and use a secure HTTP-only cookie where practical.

For local-only operation:
- bind the backend to localhost
- do not expose authentication/session endpoints to the LAN, except while the opt-in LAN mode from Issue #314 is enabled by a Manager/Administrator on the desktop host; that mode keeps exact-address binding, Host/Origin validation, same-origin HttpOnly session cookies and CSRF markers
- never store plaintext passwords
- use a strong password hashing algorithm supported by the selected Java security library
- audit important authentication/account actions
- the renderer must check session/setup status before calling protected APIs and provide first-run owner setup and sign-in flows
- first-run owner setup is shown only when `setupRequired` is true; normal sign-in is a separate state and must not show a sign-up link or unsupported account-switch action
- login JSON contract is `loginIdentifier` (username or email), `password`, and optional `rememberMe`; keep the React API client aligned with Spring Boot `LoginRequest`
- read submitted named form controls on auth submit so browser autofill works even when React change events are skipped; reject blank credentials in the renderer and retain backend request validation
- keep the request contract and state-driven UX documented in `docs/authentication-flow.md`

Account creation, role changes, suspension/reactivation, and password resets are Administrator-only backend operations. Report submission access is enforced by the backend; workers can read only their own submissions. Managers and Administrators receive farm-wide report-review permissions, while reporting configuration, threshold configuration, and emergency response remain Manager-only. Never rely on renderer navigation or hidden controls for authorization.

Authentication performance rules:
- Never reduce password-hashing work or cache password-verification results to improve timings.
- Keep setup/login stage timings free of passwords, session tokens, and other secrets.
- Public setup/login endpoints must not perform unrelated session lookups or bootstrap user-count queries in the auth filter; keep required session validation on protected routes and `/auth/me`.
- Use `scripts/benchmark-auth.ps1` and a fresh disposable SQLite database for repeatable timing runs. Keep cold-start and warm-request results separate; never claim a measured improvement without multiple before/after runs.


## 24. Audit trail

Audit every material create/update/void/restore/status/cost/stock/bird-count/money action.

An audit row contains:
- timestamp
- user
- action
- entity type and ID
- batch where applicable
- changed fields
- before/after values
- reason where required

Audit logs are append-only. Normal application code must never update/delete them.

Reopening a SOLD batch always records a reason.

## 25. Database rules

Use SQLite for the local-first database.

Required SQLite behavior:
- foreign keys ON
- WAL mode where supported
- `synchronous = FULL`

Keep transactions short.

Use Spring-managed transactions around service operations. Do not perform long-running or blocking work inside database transactions.

Tables use snake_case plurals. Java uses camelCase.

Use database constraints for:
- NOT NULL
- CHECK constraints
- foreign keys
- unique identifiers
- useful indexes

Transactions are voided rather than hard-deleted.

Reference data such as houses, suppliers, and customers is archived when historical references require preservation.

## 26. Migrations

Use **Flyway** for schema migrations.

Migrations are numbered, forward-only, and never edited after shipment.

A backup is created before migration.

Every schema migration updates `docs/database-schema.md`.

Tests apply all migrations to a clean database.

Do not mix Flyway migration ownership with ad-hoc schema creation in application startup.

## 27. Backup and restore

The database lives on a user's PC, so backups are mandatory.

Use SQLite `backup` functionality or `VACUUM INTO` through a controlled backend service.

Never copy the live `.db` file.

Backup names:

`poultry-YYYY-MM-DD.db`

If another backup exists that day:

`poultry-YYYY-MM-DD-HHmm.db`

Automatic backups should default to retaining the last 30.

Backup locations can be user-selected, including USB drives. Missing destinations must fail gracefully.

Restore:
1. validate backup
2. run `PRAGMA integrity_check`
3. reject a schema version newer than the app
4. safety-backup current DB
5. stop/close database access
6. replace DB
7. reopen DB
8. apply pending Flyway migrations if required
9. verify application health

Because the backend owns the database connection, restore must be coordinated through the Spring Boot lifecycle. The Electron renderer must never replace database files directly.

## 28. UI rules

The app is designed for farm workers.

Prioritize:
- keyboard-first entry
- logical Tab order
- Enter to save where appropriate
- today's date defaults
- last-used batch defaults
- visible units and persistent field labels that remain visible after typing
- money entry in the farm currency (for NGN, enter naira with up to two decimal places); convert string input to integer kobo without floating-point arithmetic before API submission
- readable table text and headers, with navigation and keyboard shortcuts comfortably legible at 1366×768
- plain-language errors
- confirmation before voiding
- 1366×768 usability

Abbreviations such as HDP and FCR must have formula tooltips.

All null metrics display **—**.

The UI presents data returned by the backend. It does not own authoritative farm calculations.

### Accessibility rules

- Essential normal text must meet WCAG AA contrast of at least 4.5:1 against its rendered background. Do not use the large-text exception for small labels, table headings, status text, or shortcut hints.
- Keep associated form labels in the accessibility tree. Use concise placeholders as visible names for supported controls; retain visible labels for date/time, file, and other controls that cannot safely use placeholders. Visible labels and primary navigation must be at least 12 px; navigation labels should target 13 px. Table headers, metric labels, and keyboard shortcut hints should be at least 12 px.
- Supporting metadata may remain 11 px only when it is genuinely secondary and still meets contrast requirements. Do not make primary information rely on decorative kickers, color alone, or tiny text.
- Check both Light and Dark themes. Run `node scripts/verify-a11y.mjs` as part of the production build, then manually review the rendered app at 1366×768 and 1100×700. Automated token checks do not replace rendered keyboard/visual review.
## Accessibility and keyboard navigation

- Place a skip-to-main-content link before primary navigation in DOM order.
- Keep the skip link out of the normal layout, but make it clearly visible with a high-contrast focus treatment when keyboard-focused.
- The skip link must move focus to a focusable main landmark without breaking the hash-based route.
- Manually test keyboard-only navigation on Dashboard and at least one other main screen.

## 29. Navigation

Main navigation:

- Dashboard
- Farm
  - Houses/Pens
  - Batches/Flocks
- Operations
  - Daily Records
  - Feed
  - Mortality
  - Culling
  - Health
  - Drugs/Vaccination
  - Water
- Production
  - Eggs
  - Weight & Growth
- Inventory
  - Stock
  - Purchases
  - Suppliers
- Commerce
  - Sales
  - Customers
  - Expenses
- Reports
- Settings

Batch-specific modules must follow `flockCapabilities`.

## 30. Testing

### Backend

Use:
- JUnit 5
- Spring Boot Test
- integration tests against a real temporary/in-memory SQLite database where supported
- real Flyway migrations
- service/repository integration tests
- controller/API tests for validation and error contracts

Do not mock database behavior when testing SQL, migrations, repository behavior, or transaction invariants.

### Frontend

Use:
- Vitest
- React testing tools where needed

Test UI behavior without duplicating backend business rules.

### Calculation tests

Calculations require tests for:
- zero
- one
- large values
- null denominators
- historical dates
- mortality/culling
- partial sales
- FIFO
- additional feed costs
- cost carried by remaining birds
- cost carried by sold birds
- egg cracking
- half-crate sales
- batch reopening
- farm/batch isolation

Reference vectors:

`placed 5,000 − mortality 83 − culling 20 − sold 70 = 4,827`

`(5,000 − 83 − 20) / 5,000 × 100 = 97.94%`

`4,200 / 4,800 × 100 = 87.5% HDP`

`6,000 / 3,000 = 2.0 FCR`

`0 / 0 = null`

## 31. Delivery plan

### Stage 1 — Farm foundation

Build:
- farm setup
- houses/pens
- owner account
- supplier/source information needed for batch creation
- Layer/Broiler batch creation
- placement date and opening bird count
- original bird purchase cost where applicable
- batch codes
- current-bird calculation
- batch dashboard
- farm dashboard
- audit foundation
- pre-migration backups
- Electron ↔ Spring Boot local process startup/health check

Done when a Layer or Broiler batch can be opened and its dashboard and population are correct and traceable.

### Stage 2 — Daily operations

Build:
- daily records
- mortality
- culling
- water
- health
- drugs/vaccination
- weight

A worker must be able to record a full day using the keyboard, and invalid population changes must be rejected.

### Stage 3 — Production and money

Layers:
- eggs
- cracked eggs
- egg inventory
- configurable crate size
- egg sales

Broilers:
- weight
- growth
- FCR
- bird sales
- SOLD lifecycle
- pricing/margin logic

Common:
- purchases
- inventory
- suppliers
- customers
- expenses
- revenue
- profit

Done when farm and batch totals reconcile with their source records.

Feed management was moved to Stage 8. Bird cost accounting was moved to Stage 7.

### Stage 7 — Cost accounting

Build:
- integer minor-unit money model
- required bird purchase cost history
- attributable bird cost calculation
- additional attributable batch costs
- cost carried by remaining birds
- cost allocated to sold, mortality, culling, and transfer-out birds
- transfer cost carrying into the target batch
- historical `asOf` cost reporting
- tests for exact allocation and reconciliation

Done when purchase cost, attributable cost, carried cost, and reduction cost reconcile without floating-point arithmetic.

### Stage 8 — Feed management

Build:
- configurable Layer/Broiler/BOTH feed types with explicit units
- feed purchase records with original purchase price
- purchase-time feed inventory increase and FEED expense
- batch feed usage records
- FIFO consumption using oldest available purchase lots first
- historical original purchase prices preserved
- feed inventory and remaining-cost calculations
- batch feed consumed quantity and feed cost
- feed cost per current bird
- feed cost added to attributable bird cost exactly once
- tests for one purchase, multiple purchases, partial usage, multiple prices, exhausted lots, and FIFO ordering

Feed quantities are stored as integer thousandths of the configured unit so kg, bags, and fractional quantities remain exact without floating-point arithmetic.

Feed purchase and usage dates are chronological within each feed type. Backdating a purchase before existing usage or backdating usage before existing usage is rejected because doing so would change already-recorded FIFO attributable costs without rewriting historical bird-cost events.

Done when feed purchases increase inventory and record one FEED expense, feed usage consumes the oldest stock first, no usage creates a second expense, and feed cost reconciles with attributable bird cost.


### Stage 15 — Sales and customers

Build:
- reusable farm-scoped customers with name, phone, and notes
- common sales ledger
- customer references on Layer and Broiler sales
- common sales history/filtering
- migration of existing sale customer names into customer records

Done when every new Layer or Broiler sale preserves its existing type-specific rules while also appearing exactly once in the common sales ledger with date, customer, batch, quantity, unit, unit price, and total.

### Stage 4 — Management

Build:
- expanded KPI dashboards
- reports
- charts
- exports
- alerts
- audit viewer
- backup/restore UI
- scheduled backups

Every report must use the same calculations as the batch/farm screens.

## 32. Working agreement

Before coding:
1. Read this file and relevant `docs/`.
2. Confirm the task belongs to the current stage.
3. If not, stop.
4. For schema semantics, formulas, API contracts, architecture, permissions, or Electron/Spring security changes, write a short plan and get owner approval.
5. Record non-obvious decisions in `docs/decisions/`.
6. If a farm rule is unclear, ask the owner. Do not invent one.

Definition of done:
1. Schema + Flyway migration + documentation updated when needed.
2. API DTO/schema/contract updated.
3. Service with transaction and invariants.
4. Audit behavior implemented where required.
5. Pure calculations implemented once and tested.
6. Keyboard-friendly UI with visible units.
7. Farm and batch dashboards remain consistent.
8. Electron ↔ Spring Boot integration remains healthy.
9. Frontend tests pass.
10. Backend tests pass.
11. Frontend build/lint passes.
12. Backend build/tests pass.
13. Documentation is current.

Keep commits small and focused.

If code and documentation disagree, stop and flag it.

## 33. Owner decisions already made

These decisions are intentional and should not be changed casually:

- One primary owner/operator for now.
- Batch-level dashboards plus one farm-wide dashboard.
- Farm-wide dashboard is the first/front page.
- Batch reports contain only that batch; the main report combines the farm.
- Broiler terminal lifecycle state is SOLD when all birds are sold.
- Reopening requires an audited reason.
- Feed purchases are inventory and expense at purchase time; later batch consumption is allocation, not a second expense.
- Feed types are configurable and declare a unit plus a non-empty set of applicable bird types.
- Feed quantities use integer thousandths of the configured unit.
- FIFO feed consumption preserves each purchase lot's original cost.
- Feed usage cost is added once to the batch's attributable bird-cost pool.
- Feed purchase/usage chronology is append-only per feed type so persisted attributable bird costs remain stable.
- Feed costing is FIFO.
- Original purchase price is preserved.
- Cost follows birds so sold birds carry attributable cost and remaining birds retain remaining cost.
- Water uses configurable container sizes rather than fake precision.
- Eggs are stored as individual units internally.
- UI supports crates and loose units.
- Default crate size is 30 and is configurable.
- Cracked eggs are recorded separately and are never sellable.
- Good eggs can reach zero remaining while cracked eggs remain recorded.
- Egg sales support half crates.
- Drugs cover medication and vaccines for expense classification.
- Electricity, water, transportation, equipment, and repairs are not separate expense categories in the current model.
- Broiler target margin is configurable and initially null.
- Margin updates use the latest relevant record, with confirmation before lowering the configured target.
- Farm and batch dashboards reuse the same tested calculations.
- Backend is Java + Spring Boot.
- Electron is the desktop shell and process orchestrator.
- Spring Boot is the local backend/API and database owner.
- SQLite remains the local database.
- Flyway owns database migrations.
- Maven owns backend builds.
- React + JavaScript remains the frontend.
- Frontend source uses JavaScript/JSX, not TypeScript.
- Electron renderer never accesses SQLite or backend internals directly.

## 34. Guiding principle

This is farm software, not a spreadsheet wearing an Electron costume.

Record facts.

Preserve history.

Calculate state.

Explain every important number.

Never double-count a cost.

Never lose confirmed data.

Never hide corrections.

And never sacrifice poultry math for dashboard cosmetics.

## Stage 9: Daily farm operations

- Daily records are batch-scoped and use farm-local business dates.
- A daily record stores notes and water-container entries. Bird count, mortality, culling, and feed are derived from authoritative records and are not duplicated into the daily-record table.
- Mortality and culling remain separate population event types. Both support reason and notes.
- Water is recorded as configured container size × count. Do not ask workers for invented precise volume measurements.
- Water total is calculated as the sum of configured container capacity × container count.
- Feed usage continues to be recorded through the feed module and is aggregated into daily records rather than creating a second feed ledger.
- One daily-record header is allowed per batch/date.


## 21. Display theme

- The owner-approved Pomas brand palette is deep teal `#1A4D5C` and golden yellow `#F4B41A`. This decision is dated 2026-10-27 and supersedes earlier theme decisions.
- Light mode uses white surfaces. Deep teal is used for primary actions, headings, and accent text. Gold is reserved for fills, indicators, and focus accents; never use gold text on white.
- Dark mode uses black `#000000` and near-black `#0A0A0A` surfaces, off-white body text, and gold accents. Teal is limited to fills and borders that do not carry text; never use teal text on black.
- Primary buttons use white text on teal in light mode and black text on gold in dark mode.
- Warning, critical, and error colours must remain semantically distinct from brand colours.
- Dashboard attention cards are content surfaces, not primary actions: exclude `.attention-item` from global primary-button styling, use neutral semantic panel/text tokens, and keep warning, critical, and error severity badges on distinct contrast-safe token pairs.
- All colours must be assigned through semantic CSS tokens. Do not add per-screen hardcoded colour values.
- Landing, sign-in, and first-run owner-setup screens must use the shared --auth-* semantic tokens for both themes. Keep their theme selector available before authentication; do not introduce fixed page colours in screen selectors.
- Keep the external theme bootstrap in `app/renderer/public/theme-init.js` referenced from the document head before the renderer module. It must remain compatible with the packaged renderer CSP and must not become an inline script.
- Preserve Auto, Light, and Dark behavior. Auto follows the operating system colour scheme and updates when the system preference changes.
- Update `docs/accessibility.md` and `scripts/verify-a11y.mjs` whenever theme tokens or required contrast pairs change. Keep all existing tests; never weaken or delete tests to obtain a pass.
- The automated checker validates token pairs only. Do not claim full rendered contrast or runtime layout validation without testing the running app at 1366×768 and 1100×650 in Auto, Light, and Dark.

## Local backend reliability

- Treat Spring Boot + SQLite as the source of truth for farm records; browser localStorage is not the persistence layer.
- Bound renderer API and health-check requests with timeouts. A failed request must never be represented as a successful backend connection.
- Keep an actionable unavailable/recovery state visible until a retry successfully reloads backend data, even if the health check begins responding again.
- When retrying data after an outage, preserve the mounted screen and controlled form input wherever practical.
- Test outage and restart behavior only against an explicitly disposable SQLite database. Never delete, reset, truncate, or replace a real farm database during reliability testing.
- Verify committed records after a backend restart using the same disposable database path. Document runtime tests separately from automated checks; never claim the restart drill passed unless it was actually run.

## Frontend page architecture

- Keep the renderer organized around ten top-level destinations: Dashboard, Flocks, Daily Work, Feed & Stock, Health, Production, Sales & Money, Reports, Import / Export, and Settings. Import / Export is routable through the local hash router but is intentionally excluded from the saved start-page allow-list.
- Use the local hash router in `AppShell.jsx`; do not add a routing dependency without explicit owner approval.
- Navigation must not depend on scroll position, scroll listeners, or `scrollIntoView`.
- Wrap page content in `PageSection` so inactive pages are not mounted. Keep domain calculations and persistence in the existing backend/API layers.
- Add or update renderer tests for route changes and inactive-page rendering. Keep all source in JavaScript/JSX.

## 35. Renderer font assets and network requests

- The renderer uses the system UI stack documented in `docs/font-audit.md`; do not assume Inter is installed or bundle a font without a documented UI need.
- Do not add remote font services, CDNs, or external stylesheet imports. The app must remain usable offline.
- Do not remove KaTeX or any other font/package based solely on a browser report. Verify tracked assets, dependency manifests, CSS declarations/imports, and request initiators first.
- If a web font is deliberately approved, document its exact UI use, local/offline packaging behavior, license, asset size, and use `font-display: swap` where applicable.
- Run `npm run build`; the build must run `scripts/audit-font-assets.mjs` against both renderer source and built output.
- Development and packaged renderer Network/Console checks are separate manual validation. Do not claim the packaged renderer has no missing-font errors until the packaged app has actually been launched and inspected.
- Record before/after font request counts and transferred bytes when a runtime report is supplied. Distinguish repository asset inventory from actual browser transfer measurements.


## 36. Responsive layout and supported window size

- Pomas is a desktop-first Windows app. Keep the Electron renderer minimum canvas aligned with `minWidth: 1100` and `minHeight: 650`. The production same-origin browser workspace supports authenticated WORKER, MANAGER, and ADMINISTRATOR sessions from 320px wide using role-scoped layouts (Issues #315, #406); see the responsive-layout audit.
- Do not imply phone support for the installed Electron window, which remains constrained to 1100×650. The production same-origin browser workspace supports role-scoped layouts at phone widths from 320px for WORKER, MANAGER, and ADMINISTRATOR sessions; see docs/responsive-layout-audit.md. Do not claim runtime acceptance from source inspection or CSS tests alone.
- At supported dimensions, keep primary navigation reachable, prevent page-level horizontal overflow, and contain wide data tables in their own scroll region. Forms and action buttons must remain operable.
- Before introducing a hamburger menu or other navigation redesign, reproduce and record the failure at a supported window size. Follow `docs/responsive-layout-audit.md` and distinguish static source inspection from actual browser/Electron runtime verification.
- Resize and test the packaged Electron app at its 1100×650 minimum and at the 1366×768 default. Do not claim runtime validation unless those checks were actually performed.


## Connection status presentation

Show local Spring Boot API connection state in exactly one primary UI location: the top-bar status pill. Use a clear connecting label before the first health check completes, then connected or unavailable. When connectivity is lost or returns but data has not yet been refreshed, retain the prominent recovery alert and Retry connection action because it communicates the required recovery step, not a duplicate passive status. Do not reintroduce the same connection state in the sidebar or bottom status bar. Keep the app shell usable without a bottom status bar.

Validate the renderer with the backend available, during startup, and with the backend stopped. Confirm the top-bar state updates and the outage alert remains understandable and retryable. These runtime checks must be recorded as not run unless actually performed.


## 37. Audit activity presentation

- Audit records are immutable source data. Humanize values in the renderer only; never rewrite stored action, entity, reason, or timestamp values to improve display.
- Render audit timestamps in the farm's configured IANA timezone (for example, `Africa/Lagos`). Use a consistent day-month-year and 24-hour time format, including seconds. ISO fractional seconds beyond milliseconds may be truncated only for display parsing.
- Handle invalid/missing timestamps and missing/unknown action/entity values with readable fallbacks. Unknown non-empty values should be humanized rather than hidden.
- Keep the dashboard audit table inside its existing scroll container so long values do not force page-level horizontal overflow at the supported 1100×650 and 1366×768 window sizes.
- Cover timestamp formatting, nanosecond ISO values, timezone fallback, known action/entity labels, and unknown/missing values with Vitest. Runtime table-width verification is a separate manual check.


## 38. First-run farm dashboard empty state

- Show first-run guidance only when the farm has no houses or batches, core calculated metrics and feed type count are zero, and there are no audit records. Do not classify a farm as empty solely because one metric is zero.
- Explain the sequence: create a house/pen, create a batch, set up and record feed, then enter daily records. Actions must navigate to the existing local hash routes.
- The empty state is presentation-only. Never seed, synthesize, or write demo records to the database.
- Keep the normal dashboard metrics, feed, attention, and audit layout for populated farms or farms with meaningful recorded activity.
- Cover the empty and populated states with renderer tests. Validate with a clean disposable database and a populated test farm; never reset or alter a user's real database.


- Keep setup guidance data-driven after the first house is created. The dashboard checklist must derive completion from saved house, batch, feed-type, and inventory-item records, and remain visible until complete or dismissed.
- Keep the checklist dismissal local to the current computer. Do not treat page visits as completed setup tasks.
- Every top-level page must provide concise contextual help and a next-action link. Keep those links aligned with the documented hash routes in docs/frontend-navigation.md.
- Cover empty, partially configured, completed, and dismissed checklist states in renderer tests; test page-help navigation as well.

## Stock alert rules

- An active feed type with no purchase history and no usage history is configured but not yet stocked; do not emit a low-feed-stock alert for it.
- Once a feed type has purchase or usage history, a depleted balance is a critical alert. When stock remains, warn only when estimated cover is at or below three days.
- Inventory reorder level `0` disables low-stock alerts for that item. Positive reorder levels are active thresholds: stock at or below the threshold alerts, with zero stock critical and positive stock warning.
- Archived inventory items are excluded from alerts. Never rewrite existing reorder levels to suppress an alert.
- Farm dashboard inventory-alert counts must use the same positive-threshold rule as the attention list.
- Keep all attention rules backend-owned in `AttentionService`. Every insight must expose detection date, affected metric, rule ID/description, explicit threshold context, suggested action, and batch/house attribution when applicable. Recompute from source records so resolved alerts clear; do not persist duplicate/stale alert rows.
- Trend alerts must compare like-for-like windows and require sufficient non-zero baseline data. Never invent zeros for missing records. Do not alert on poor FCR until an approved farm-configurable or bird-type/age benchmark exists.

## 39. Report exports and date scope

- Farm dashboard and farm/batch reports share one inclusive date range with Today, Yesterday, Last 7 days, Last 30 days, Last 90 days, This month, Last month, This year, and Custom range presets.
- Preset boundaries use the farm's IANA timezone, not the computer's timezone. Date-only values remain calendar dates through the API. Audit timestamps are filtered using farm-local day boundaries converted to instants.
- Custom ranges require both dates and start date <= end date. Reject invalid ranges before requesting data and show clear feedback.
- Compatible activity metrics, production record tables, report previews, exports, audit activity, and production charts use the same selected from/to range. Range changes must never write or mutate farm records.
- Current/lifetime snapshots such as current live population, house occupancy, feed stock, egg inventory, and batch-to-date values remain snapshots. Do not silently filter them as period activity; label the distinction in the UI. Changing a reporting period must not clear or cancel the current dashboard snapshot; refresh only the period-scoped report data. If a custom range becomes invalid while a request is in flight, clear the affected report loading state because no replacement request will run.
- Backend period responses expose raw period totals and range-filtered source rows. React may derive presentation-only period metrics, including profit from integer minor-unit revenue minus expenses. Do not persist these derived display values.
- CSV exports use stable documented columns with report type, period start, period end, snapshot date, section, record, field, value, and unit. PDF exports include the report title, selected period, and separate snapshot date, readable column headings, row separation, and repeated table headers when a report spans pages.
- Export formatting may serialize renderer-derived display metrics supplied by the request, but must not independently recalculate farm metrics.
- Production trend endpoints retain their 366-day maximum. A longer custom range may still filter other report panels; the chart must show a clear range-limit state.
- Test month/year boundaries, leap day, custom and invalid ranges, farm-local dates, inclusive boundaries, range filtering, current-snapshot preservation, export metadata, and backend reconciliation.

## 40. Production trend charts

- Layer production trend is backend-owned HDP% = total eggs collected on the business date (good + cracked) ÷ live layer birds on that date × 100. Use the historical bird-population calculation for each date; do not calculate the denominator in React.
- Broiler daily average weight is total sampled weight in kilograms ÷ total sampled birds for all weight records on that date. Aggregate grams and sample counts before dividing; do not average record averages.
- Layer HDP and broiler average-weight endpoints accept only their matching batch type. They must reject incompatible batch types and dates before placement.
- Trend ranges are inclusive and limited to 366 days. If no start date is supplied, use the most recent 30 days but never start before batch placement.
- Return a point for every calendar day in the selected period. A date with no production record has `value: null` and `recorded: false`; never turn a missing record into zero. An explicitly recorded zero-egg collection is a real 0% value.
- Use kilograms for broiler average weight and percent for HDP. Backend responses include metric/unit and the missing-day policy.
- Charts must display loading, empty, and error states; accessible names; dates and values in tooltips; and visible gaps for missing days. They must refresh after relevant successful production writes.


## Farm water unit label

- The farm's water unit label is a display label, defaulting to `litres`. Changing it must never convert or rewrite stored container capacities, container counts, or historical water quantities.
- Read the label from farm settings for water-entry forms and farm/batch report views and exports. Do not hard-code `units` or `litres` in a water-specific display.
- Water unit setting changes must be audited with both the prior and updated settings snapshots so the change is traceable.
- Keep the migration forward-only. Migration tests must start from a pre-label database containing existing water records and assert the label default plus unchanged numeric capacity/count values.


## JSX text and line breaks

- Never paste the two-character escape sequence `\\n` between JSX elements to represent visual spacing or a line break. JSX renders it as literal text. Put each element on its own JSX line and use semantic grouping, CSS `gap`, or an explicit layout wrapper for spacing.
- When reviewing escaped text, distinguish source-code formatting from user-entered values. Fix only unintended hard-coded UI escape sequences; never globally strip or normalize backslashes in user-provided names, notes, reasons, or other stored text.
- Add a renderer regression test for any reported literal escape sequence so the affected screen is checked as rendered DOM text.


## Multi-type feed applicability

- Feed applicability is a non-empty set of `LAYER`, `BROILER`, and `TURKEY`; every non-empty combination is supported.
- Persist the set in `feed_type_applicability`. The legacy `feed_types.applicable_type` field is compatibility metadata only and must not drive business rules.
- V32 maps legacy `BOTH` to all three supported types and maps each legacy single type to its matching one. Never infer applicability from feed/product names.
- Validate applicability in FeedService, historical feed CSV preview/import, and batch feed usage. The renderer shows independent checkboxes and filters Daily Work options to active feeds compatible with the selected batch.
- Do not modify feed purchases, feed opening balances, feed usage, FIFO allocation, or expenses while migrating applicability. Add backend coverage for every one-, two-, and three-type combination and a migration test that preserves feed history.

## Opening feed stock and FIFO valuation

Opening feed stock is stored in the existing `feed_opening_balances` table. Do not create a duplicate feed ledger or a purchase, supplier, invoice, or expense for opening stock. Opening balances enter the same FIFO sequence as purchased lots, ordered by effective date and then creation timestamp. Opening lots are unvalued: never assign zero or estimated cost. If a usage consumes any unvalued opening quantity, its total feed cost is unknown (`null`). Preserve and allocate the known cost portion consumed from purchased lots to the batch bird-cost pool, exposing it as `knownFeedCostMinor`; never invent cost for the unvalued portion. A usage consuming only opening stock has no known purchased-feed cost and creates no bird additional-cost event. Remaining or consumed inventory cost, batch feed cost, and per-bird feed cost must remain unknown whenever their included quantities contain unvalued stock. Render unknown as “Unknown”, never as currency zero.

An opening balance may be dated before a later purchase, but cannot be dated before the latest existing usage, effective sale, or opening-balance entry for the same feed type. A purchase cannot be backdated before the latest usage, effective sale, opening balance, or purchase. A usage or sale cannot be backdated before the latest usage or effective sale; each consumes only lots available on its own business date, so it may precede a later purchase or opening lot. Within one business date, lots and movements are ordered by server creation timestamp and then stable ID; a same-day lot created after a sale or usage cannot fund that earlier movement. These rules prevent retroactive changes to FIFO allocations. Preserve the existing purchase rule that an actual purchase creates exactly one feed expense. See `docs/decisions/2026-10-02-feed-management.md`.


External FEED sales are also included in the shared sales read model, but their authoritative transaction is `feed_sales`, not the batch-required `sales` table. A FEED sale has no batch association and must not be attributed to flock revenue or production margins. It reduces the same feed FIFO stock pool as internal usage, records sale revenue, and creates neither a FEED purchase expense nor a batch bird-cost event. Store immutable lot allocations and preserve unknown opening-stock costs as NULL. A sale cannot be backdated before the latest effective usage or sale, and it consumes only lots available on its business date. Reversed feed sales remain visible in history but are excluded from effective revenue, customer spend totals, and FIFO stock calculations. Require a reason and append-only `FEED_SALE` transaction reversal plus audit event. Only reverse a sale when no later active feed usage or sale depends on its allocation; correct dependent movements first. Do not add payment status, credit balances, or receipts.


## Contextual side drawer (Issue #224)

- Use the shared renderer primitive `app/renderer/src/components/ContextDrawer.jsx` for contextual inspection/editing of existing records. Keep short creation and confirmation flows in the shared modal system.
- Opening a drawer must not navigate, remount the active page, clear filters, change selection, or reset list scroll. Keep the underlying page mounted and render the drawer in a portal.
- Keep API access, validation, calculations, transaction rules and persistence in existing page/context and Spring Boot layers. The drawer is presentation-only.
- Support small/medium/large sizes, read-only/editable modes, loading/error states, safe backdrop close, Escape, focus trapping/restoration, body-scroll locking and explicit discard confirmation for dirty edits.
- Do not invent fields or fetch additional detail data unless the existing workflow supports it. Feed purchase detail remains out of scope until purchase history is exposed to the renderer.
- Add Vitest coverage and update `docs/contextual-drawer.md` plus relevant manual test instructions when the drawer contract changes.


## Client-side form validation

- Use the shared `ValidatedForm` component and `app/renderer/src/utils/formValidation.js` for farm workflow form validation. Authentication keeps its existing sign-in validation feedback. Use concise placeholders as the visible names for supported farm-workflow controls, while retaining associated semantic labels for assistive technology. Required fields must be identified in the placeholder or native select prompt. Keep visible labels for native date/time controls and controls that cannot safely use placeholders. Show field-level errors and a multi-error summary, and focus the first invalid field.
- Preserve entered values after client validation and API failures. Disable submit while pending and prevent duplicate requests.
- Validate only rules supported by existing field attributes and API/domain contracts. Negative quantities are invalid unless the field explicitly permits them; respect `min`, `max`, and `step`.
- Parse naira inputs with `parseNairaToKobo` and retain integer kobo in API payloads. Never introduce floating-point money arithmetic or display raw minor units.
- Map backend Bean Validation field details to controls when supplied. The backend remains authoritative for population, FIFO, lifecycle, duplicate, financial and all other domain invariants.
- Do not invent phone-number formats: customer phone is optional without a format constraint; supplier phone is optional and capped at 40 characters by the current API contract. A client-side supplier-name duplicate check may improve feedback because the backend enforces that unique name; the backend remains authoritative. Do not pre-check customer names because the customer create API does not enforce uniqueness.
- Update `docs/form-validation.md` and its manual mock-data steps when validation behavior changes. Run focused renderer tests, then the full test, lint, backend verification and build commands. Do not claim manual desktop checks unless performed with a disposable database.

## Branded startup loading screen

- While the initial authentication and farm-data bootstrap is pending, show the Pomas startup screen rather than a plain text loading message.
- Use the existing local Pomas logo asset; do not load remote images, fonts, scripts, or other network resources.
- The startup screen includes the Pomas name, a short product description, and an accessible continuously rotating loading indicator.
- Background, text, muted text, and spinner colors must follow the active `data-theme` tokens so the screen works in both light and dark mode.
- Keep the loading state presentation-only. Do not add artificial delays, block startup on animation, or change authentication/backend readiness behavior.
- Cover the startup screen in renderer tests and manually verify both light and dark appearance plus transition into sign-in, farm setup, and the dashboard.


## Batch performance comparison

- Batch comparison reuses the existing backend batch reports and calculation services. Spring Boot owns every comparison value; the renderer only filters, formats and visualizes returned metrics.
- A comparison accepts 2–8 unique batches from the active farm and one shared inclusive from/to date range. Activity totals must use both boundary dates. Population and average-weight values are snapshots at the range end; show each batch's placement date. FCR remains the existing backend batch-to-date metric and must be labeled as such.
- Apply bird-type and house filters to both the selectable batch list and the compared chart/table. Selected batches excluded by active filters must not silently appear in results.
- Compare initial/current population, mortality rate, feed quantity/cost, revenue, expenses and profit across all selected batches. Compare egg production only when every selected batch is a LAYER. Compare average weight and FCR only when every selected batch is BROILER or TURKEY.
- Feed quantity and FIFO cost must be calculated from feed usage events inside the selected date range while preserving the full FIFO history needed to value those usage events. Do not recompute FIFO from only the selected range.
- If no feed usage, mortality event, or egg collection exists in the selected period, show the metric as missing rather than inventing a zero. Unknown feed costs remain null.
- Feed quantities are recorded in configured feed units. Never sum quantities across different units within one batch; return a missing quantity in that case while retaining a valid FIFO cost. Show each batch's actual unit in the table and chart feed quantity only when every selected batch has the same single unit. Money remains integer minor units and must use the shared money formatter.
- The comparison chart must show one unit-consistent metric at a time. The accessible comparison table must expose metric units, each batch's type and placement date, and the common reporting period.
- Test layer-only, meat-bird-only, mixed selections, missing histories, duplicate/invalid selections, FIFO costs across period boundaries, and batches with different placement dates. Do not fabricate missing metrics.

## Shared data-table sorting and pagination (Issue #235)

- Use the shared `DataTable` for consistent column sorting and page controls. Columns may provide `sortValue(row)` when the displayed field differs from the sort value; mark action columns `sortable: false`.
- Sorting is stable: equal primary values are ordered by the row's unique ID in ascending order, independent of primary sort direction. Persisted farm records must expose stable IDs.
- Page sizes are 10, 25, 50 and 100. Apply filtering, sorting, then pagination. Reset to page one when filters or page size change and clamp the current page when rows are removed.
- The current shared renderer component paginates loaded rows only. This is not database pagination. Do not describe large histories as scalable until relevant API and SQL repository queries are bounded and return total counts. Preserve existing API response behavior when introducing paged responses.
- See `docs/data-table-pagination.md` for the current contract and server-pagination limitation.


## Contextual row actions (Issue #236)

- Use the shared `RowActionsMenu` through the optional `DataTable rowActions(row)` callback for contextual record actions. Return stable action IDs and use `visible`, `disabled`, `disabledReason`, and `destructive` to communicate applicability and lifecycle restrictions.
- The page/context owns action configuration and must call existing backend-backed workflows. The menu is presentation-only; Spring Boot remains authoritative for authorization, lifecycle validation, transaction safety, persistence and audit.
- Never expose unrestricted edit/delete for posted financial or stock transactions. Use the audited reversal-plus-replacement workflow and existing confirmation UI.
- See `docs/contextual-row-actions.md`. The shared primitive is not a completed domain integration: migrate relevant module pages and add backend invalid-operation and audit tests before closing Issue #236.


## Progressive disclosure for farm-entry forms (Issue #239)

- Use `app/renderer/src/components/OptionalFields.jsx` to group optional secondary form fields. It uses native `details/summary` and keeps field controls mounted while collapsed, preserving their values.
- Essential and domain-required fields remain visible. Never hide required values to shorten a form.
- Keep optional controls inside the existing `ValidatedForm` and preserve current validation, API payloads, backend authority, and offline operation.
- Do not add optional UI fields that the current API cannot persist. Add the complete backend contract and migration first when new invoice, expiry, receipt, payment, or diagnosis metadata is approved.
- See `docs/form-validation.md` for current module coverage and test steps.


## Multi-step workflow forms (Issue #240)

- Use `app/renderer/src/components/MultiStepForm.jsx` only for complex multi-group workflows. Do not turn short forms into wizards.
- Keep all step controls mounted while inactive panels are hidden so controlled values persist and final `ValidatedForm` validation can inspect the full payload.
- Continue runs the shared `validateForm` rules against only the active step, including required fields, numeric constraints, dates, patterns and integer-kobo naira parsing. Back preserves values. The final step must review the complete submission and permit correction before saving.
- Submit through the existing page/context callback and API payload. Keep final validation, backend field errors, pending state and duplicate-submit protection in `ValidatedForm`.
- Place creation wizards inside `ModalForm` where cancellation must warn about unsaved work. Preserve values after API failures; reset only after successful save or confirmed discard.
- Spring Boot remains authoritative for business validation, transactions, calculations and persistence. Do not add UI-only fields or duplicate financial/stock writes.
- See `docs/multi-step-forms.md` for current batch/feed purchase coverage and manual mock-data steps.


## Safe undo and correction (Issue #241)

- A short-lived toast action is permitted only when a matching transaction-specific backend undo endpoint revalidates eligibility. Toast expiry is a UI affordance, not the security check.
- Currently supported: Undo for the latest effective BROILER/TURKEY weight record only. It requires an authenticated owner, a reason, no later effective measurement, and an append-only WEIGHT_RECORD reversal plus audit event. Original rows remain stored; effective weight history excludes reversed rows.
- Do not expose Undo for feed, stock, expenses, drugs, population, transfers, egg records, bird sales, or inventory until each owning domain has atomic audited reversal and dependent-ledger recalculation. Feed usage must rebuild FIFO and bird-cost allocations or reject.
- See docs/safe-undo.md and docs/decisions/2026-10-26-auditable-transaction-corrections.md.

## Global quick actions

- Keep one global Quick actions entry point in the application top bar. Do not duplicate the same task shortcuts in individual pages or dashboards.
- The dashboard is for farm status, attention items, and recent activity; common task shortcuts belong in the global menu.
- Keep the menu's action catalogue aligned with existing page routes and workflows. Preserve active-batch context, and hide actions when their required active batch, compatible feed stock, feed type, or inventory item is unavailable.
- Quick actions are navigation and workflow entry points only. Reuse existing forms, validation, API handlers, and backend business rules. Do not add a parallel form or persistence path.
- Add renderer tests for action visibility, route/context behavior, keyboard operation, and the absence of duplicate dashboard shortcuts when changing the menu.

## Guided workflow library

- The desktop Help menu and contextual page guide expose a searchable, category-filtered tutorial library for common workflows.
- Task guides navigate to real screens, explain the steps, summarize learning, and offer a deliberate "Try with farm data" action.
- Current walkthroughs are non-persisting instructional practice. Do not seed records, populate live forms, call write APIs, or submit data from tutorial flows. See `docs/guided-learning.md`.
- Any future hands-on demo must use a separately configured disposable backend/database and verify the database path cannot resolve to farm data before enabling writes.



## Post-commit draft cleanup (Issue #280)

- A successful backend transaction is committed independently of renderer draft cleanup. Cleanup failures must not throw into or interrupt the transaction's success path, including list refresh and form reset.
- Persist `posted: true` on a draft before attempting post-commit cleanup. Restore this state across application restarts, show the non-resubmission warning, and skip autosaving/submitting posted drafts.
- If draft cleanup fails, preserve the posted guard and allow the user to retry Discard draft. Never submit the committed transaction again and never delete/reverse its ledger record as part of draft cleanup.
- Cover the failure path with renderer regression tests and keep the manual desktop check marked not run unless tested against a disposable database.


## Destructive action dialogs

Use the shared in-app `Modal` / `ConfirmAction` components for destructive
actions that require confirmation or a reason. Do not rely on browser-native
`window.prompt()` or `window.confirm()` in the Electron renderer. Keep
business validation and persistence in the existing API/backend layers, and
keep the dialog open when a destructive request fails so the operator can
review the error.


## Review Centre hardening

- Automated report checks must compare a proposal with the relevant official records before approval/merge. Define identity per report type; never use a global same-date duplicate rule because multiple legitimate events may occur on one day.
- Current official-record conflict checks cover an existing daily record for the same batch/date and an exact expense match across farm, batch scope, business date, amount in integer minor units, category, and normalized description. Other report types remain explicitly incomplete until their domain-specific identity and conflict rules are implemented.
- Submission-level duplicate checks must inspect the immutable submitted version, not a mutable current draft, and resolve the report's business date from its supported date field.
- Warnings remain reviewable warnings. Do not bypass a warning without the existing explicit Manager override and reason. Critical domain validation and transaction failures are never overrideable.
- Every merge adapter, official domain write, provenance link, lifecycle transition, workflow event, and audit write must remain in one transaction. Add failure-injection tests after each write boundary; a failed merge must leave no official side effect and must not remain MERGED.
- Version-checked transitions must be compare-and-set operations. Add concurrent tests proving that competing decisions/merges cannot both win for the same version.
- Post-merge corrections must use the approved transaction-specific reversal-plus-replacement design. Never add a generic table-name/SQL dispatcher or mutate the original official record in place.
- See `docs/report-submission-review.md`, `docs/review-centre-hardening.md`, and `docs/decisions/2026-10-26-auditable-transaction-corrections.md`.

## First-run onboarding

- After authentication, farm onboarding applies only to MANAGER and ADMINISTRATOR accounts on a farm-less installation. WORKER accounts always bypass farm setup and open the restricted Worker reporting workspace; they use the host farm's report references and must never create or configure a separate farm. Existing farms bypass onboarding unless a locally saved onboarding record has `farmCreated: true`, which resumes the unfinished post-creation steps.
- Reuse the authenticated account's full name and email; do not ask for credentials or birthdate again. Email is read-only. Name edits use the existing audited account-update API; do not add a parallel profile endpoint.
- Create the farm only at the farm-setup step through the existing `farmApi.create` contract. Persist the farm-created marker before moving to poultry-type and priorities steps; when resuming, never issue a second create request.
- Role, discovery source, poultry-type selections and priorities are stored as local onboarding preferences only. Do not treat them as permissions or operational configuration, and do not create houses, batches, feed, inventory, sales, expenses or other operational records from these selections.
- Save wizard progress locally under `pomas:onboarding:v1`; clear it only when the user chooses GO TO DASHBOARD. This metadata is not farm ledger data and must not be used as an authoritative permission or operational setting.
- Keep the wizard offline-capable and use only local assets/CSS. No remote illustrations, fonts, maps, analytics, telemetry or CDN resources.
- Preserve existing farm data and auth flows. Add renderer tests for progression, multi-select, resume after restart, duplicate-farm prevention, validation and existing-farm bypass. See `docs/onboarding.md`.


## Atomic Manager Review merge

- The official domain adapter write, merge-operation claim, report provenance link, MERGED lifecycle transition, MERGED workflow event, and audit row must share one Spring-managed database transaction. Do not use REQUIRES_NEW for any part of this sequence.
- Treat `merge_operation_key` as the idempotency key for the entire merge. A committed retry with the same key returns the original result without invoking a domain adapter again. A different key for an already-merged submission is a conflict, not a successful retry.
- Keep the unique database index on `merge_operation_key` so a key cannot claim two submissions. Translate a key collision to a stable API conflict.
- Claim the merge with a compare-and-set update constrained by submission ID, approved lifecycle state, and matching current, submitted, and decision versions. Never rely on a prior read alone for concurrency protection.
- Concurrent database lock conflicts must not produce partial ledger writes. Return a retryable conflict and require clients to reuse the same Idempotency-Key.
- Any exception after an official write must roll back the official record, merge key, provenance, lifecycle status, workflow event, and audit row together. Add failure-injection coverage at early and late transaction boundaries.
- Test same-key retries, different-key retries, cross-request concurrency, and rollback after the final audit write. Run focused integration tests and the complete backend suite before considering the change verified.
- See `docs/review-centre-hardening.md` and `docs/report-submission-review.md`.

## Manager Review automated validation gates

- Keep submission authorization at the Spring service boundary. Workers, Administrators and Managers may submit their own reports. MANAGER and ADMINISTRATOR may review, authorize warnings on, and merge other users' submissions; assignment remains limited to active Manager accounts. A reviewer must never review, authorize warnings on, or merge their own submission.
- Every automated check run must verify the authenticated actor's allowed role and farm scope, plus the exact immutable submitted version, report type and payload. A missing or mismatched version is BLOCKED.
- Keep DTO/Bean Validation and domain-reference checks server-side. Batch, feed, date, batch-type, population and money constraints must use existing authoritative domain services and repositories.
- Duplicate/conflict checks must use report-specific business identity. Never treat every record on the same date as a duplicate. Warnings must identify the conflicting official record and require explicit Manager authorization where marked overrideable.
- Re-run the full validation set immediately before merge. If current farm data changes the result, return the submission to FLAGGED or BLOCKED and do not write official records.
- Add regression tests for unauthorized review actions, invalid report payload/version integrity, duplicate official records, and data changing between approval and merge.

## Emergency alerts, reporting schedules, and notifications

- Emergency incidents are separate from operational ledgers. Creating, acknowledging, escalating, or resolving an incident must never write mortality, medication, inventory, financial, or production records.
- Any authenticated WORKER, ADMINISTRATOR, or MANAGER may submit an incident. Workers and Administrators see only their own incidents; Managers may see the farm-wide incident queue and perform response actions.
- Manager acknowledgement, escalation, and resolution require backend authorization and append-only incident history plus audit entries. Escalation must create a renewed Manager notification; it must not silently change incident severity or official records.
- Reporting schedules and thresholds begin unset. Do not invent farm deadlines, frequencies, grace periods, or numeric thresholds. Use the active farm timezone for schedule evaluation and display.
- Missing-report tracking is informational. A missing submission is not an explicit zero, no-activity statement, or unknown value, and must never synthesize an operational record.
- Notifications are database-backed and recipient-scoped. A user may list or mark read only their own notifications. Relevant report submission, assignment, discussion, review decision, emergency, configured threshold, and overdue-schedule events notify their intended recipients.
- Keep notification delivery local to SQLite. Do not add cloud push, email, SMS, telemetry, or internet dependencies without explicit approval.
- The `manager_notifications` table is the existing durable notification store despite its legacy name; do not create a second notification ledger.
- Keep the Alerts & Reporting page available to all roles for emergency submission. Only Managers may access farm-wide incidents, schedule configuration, missing-report views, and review notifications. Backend service authorization remains authoritative.
- Verification: `cd backend && mvn test -Dtest=ReportSubmissionIntegrationTest`; `npm test -- --run app/renderer/src/pages/IncidentReportingPage.test.jsx`; then run the full backend and frontend suites plus lint/build.


## Evidence attachments, post-merge corrections, and backup recovery

- Report evidence is associated with an immutable `report_submission_versions` row and uploader. Keep the existing 5 MB per-file and 10-file-per-version limits and the JPEG, PNG, PDF, and UTF-8 text allow-list. Validate actual file signatures/content, not only the browser MIME label. Evidence bytes are stored in the SQLite BLOB table, so a consistent SQLite backup includes workflow metadata and evidence together.
- Workers may upload evidence only to their own editable server draft / changes-requested version. A new saved report version does not inherit attachments from an earlier version. Keep the original local file until the upload is confirmed; offline local draft storage does not persist binary evidence.
- Post-merge corrections must use the immutable source submission/version and its official-record provenance link. Use a typed correction adapter that calls the owning domain service; never add a generic table-name or SQL dispatcher.
- The current post-merge correction adapter supports `WEIGHT_RECORD` only. The Manager Review Centre must show every correction event's original and replacement record IDs, reason, actor, and server timestamp, while retaining all provenance links in the visible history. It preserves the original row, creates a replacement, records a `CORRECT` reversal with replacement reference, and appends submission provenance/event and audit data in one transaction. It conservatively requires the original measurement date and latest effective measurement. A replacement becomes the next effective provenance link and may be corrected in a subsequent audited chain step; each original row can be reversed only once. Other transaction families remain unsupported until their complete dependent-ledger reversal/rebuild semantics are implemented and tested; return a conflict rather than partially correcting them.
- Backup creation must use SQLite `VACUUM INTO` to a unique temporary file in the destination directory, validate SQLite integrity, foreign keys, and Pomas/Flyway schema compatibility, then atomically publish the final `.db` file. Remove failed temporary snapshots; never expose a partial final backup.
- Restore must validate the selected backup and the staged copy before stopping Spring Boot, create and validate a pre-restore `VACUUM INTO` safety snapshot while the backend owns SQLite, stop the backend, and use same-volume rename for replacement/rollback. Remove stale `-wal` / `-shm` files before opening a replacement or recovered database. Keep the validated safety snapshot as fallback. Never raw-copy a live database.
- Verify backup creation and restore recovery with disposable databases, including WAL-visible data, invalid/corrupt files, failed startup after replacement, rollback restoration, and Windows open-file behavior. Never run destructive restore tests against real farm data.


## Security, regression, and mock-data acceptance testing

- Keep HTTP security acceptance tests at the Spring MVC boundary with `poultry.auth-required=true`. Test anonymous access, CSRF request markers, role boundaries, session revocation/role refresh, and the explicit credentialed CORS origin allow-list.
- Renderer route visibility is not an authorization boundary. Every new role-sensitive endpoint needs positive and negative HTTP tests for the relevant roles.
- Synthetic acceptance fixtures must use isolated in-memory or uniquely created temporary databases and disposable Spring contexts. Never seed mock data into `data/poultry.db`, AppData, backup folders, or any real farm database.
- Cross-module mock-data scenarios should reconcile persisted operational records against dashboard/report totals, including bird population, feed stock, egg inventory/sales, revenue, and expenses where included.
- CI must run frontend lint/tests/build, backend compile/tests/verify, and Windows installer packaging. CI results do not replace the manual disposable-Windows restore and desktop acceptance checklist in `docs/security-regression-acceptance.md`.
- Do not claim manual acceptance steps have passed unless an operator has run them and recorded the environment, version, schema, date, and outcome.
- See `docs/security-regression-acceptance.md`.


## Host interruption safety for report submissions (Issue #300)

- Persist each report draft locally before any host/network request. Keep the local recovery copy when draft creation, version save, submission, refresh, or attachment listing fails.
- Generate and persist a stable submit Idempotency-Key in the local draft before sending the submit request. The backend must commit that key atomically with the SUBMITTED transition; a same-key retry returns the original submission without duplicate events, audit entries, notifications, or official writes. A different key must not submit the same already-submitted version again.
- Saving a new editable report version clears the previous submit operation key, allowing that new version one distinct submission attempt.
- Treat a lost HTTP response as an unknown outcome, not proof of failure. Reconcile by fetching the server submission and comparing its persisted submit operation key before cleanup. Keep the draft and key until the server outcome is confirmed.
- Mark a confirmed submitted local draft as `posted: true` before attempting cleanup. Posted recovery copies are non-editable and non-submittable; cleanup only removes the local copy and never touches the server submission or official ledger.
- Use a deterministic merge Idempotency-Key based on submission ID and approved version. A retry after timeout/restart must reuse that exact key; the backend remains authoritative for idempotency and transaction rollback.
- Test offline draft retention, interrupted submit response followed by same-key reconciliation, one SUBMITTED event per key, and interrupted merge response followed by same-key retry. Verify runtime restart behavior only against a disposable database.


## Existing farm records, calculations, and offline operation (Issue #302)

- Preserve the existing SQLite farm database and the pinned packaged user-data directory `%APPDATA%/Poultry Farm Manager` across upgrades and product branding changes. Never silently initialize a replacement empty farm when an existing database is present.
- Keep existing domain services and persisted source records authoritative for population, feed FIFO costing, production, sales, expenses, dashboard totals, and reports. Review workflows must not create a parallel operational ledger or duplicate calculations.
- Normal farm operation must remain local-first and usable without internet access. Do not introduce remote runtime dependencies, CDN assets, telemetry, cloud APIs, or internet-only authentication into the normal operation path without explicit approval.
- Run the isolated `MockFarmAcceptanceIntegrationTest` and full backend/frontend/build gates for changes touching existing farm workflows. Its fixture must remain isolated from real farm data.
- A CI pass does not prove Windows upgrade continuity or offline desktop behaviour. Follow `docs/issue-302-existing-farm-regression.md` on a disposable Windows profile before release; record the actual app/schema versions and outcome.


## Opt-in LAN access (Issue #314)

- LAN access remains disabled by default. Discover only configured RFC1918 IPv4 unicast addresses; validate the exact interface/address pair again immediately before binding. Never bind to wildcard addresses or silently fall back to another interface.
- Network transitions must be serialized. Publish a LAN URL only after the selected-address backend proves its process identity healthy. If LAN startup fails, stop that process and recover loopback-only mode; if recovery also fails, leave no LAN listener running and surface a fatal recovery error.
- Backend restarts must preserve the exact existing SQLite database path and must never copy, recreate, migrate, or otherwise mutate farm data as part of changing the listener.
- LAN access controls are available only in the desktop host and only to a live MANAGER session. Keep the listener disabled by default, require native confirmation, and do not publish the URL until backend identity and production browser workspace checks pass. Do not call the feature production-ready until the complete automated suite and disposable-Windows manual acceptance are recorded. See docs/lan-access.md.


## Secure opt-in LAN access (Issue #314)

- Serve the production React renderer from the same Spring Boot origin as the API by packaging `dist/renderer` under classpath `static/` in the backend JAR. Browser-only production mode must use `window.location.origin`; keep Vite development API routing explicit and loopback-only.
- LAN mode is a host-controlled runtime flag. Packaged JVM args and development environment must both set `poultry.lan.enabled` consistently with the exact selected bind address.
- In LAN mode, validate every request Host against the actual bound local IPv4 address and local port. If Origin is present, require an exact same-origin match; state-changing requests require both exact Origin and the existing X-Requested-With marker. Do not accept opaque `Origin: null` in LAN mode. CORS remains an explicit allow-list and drops null-origin access while LAN is enabled.
- Only a live MANAGER or ADMINISTRATOR session may list network interfaces or enable/disable LAN access. Revalidate the session in Electron main over the currently active backend origin; renderer role checks are presentation only. Use native confirmation dialogs for both transitions.
- Before switching the desktop window or publishing the LAN URL, verify the served root is the built production React workspace. Move the HttpOnly session cookie between the loopback and selected private host in Electron main only; never expose the token to renderer JavaScript.
- A LAN URL is reachable only after exact-address bind, backend identity health, and browser workspace verification. On any failed transition, stop LAN mode and recover loopback. Never use wildcard binds or change the SQLite path/data.
- Plain HTTP LAN mode is for trusted private networks only. Do not add port-forwarding, public hosting, or automatic firewall changes. See `docs/lan-access.md`.


## Worker mobile browser workspace (Issue #315)

- The installed Windows Electron desktop remains desktop-first with a minimum 1100×650 window. Phone support applies only to the production same-origin browser workspace and authenticated WORKER role.
- On phone widths (320px and above), Worker navigation exposes only My Reports, Alerts & Reporting, and Sign out. Preserve the existing hash routes and sign-out API; do not add a second router or a mobile-only authentication flow.
- Workers remain restricted to their own submissions and incidents. A responsive layout is not an authorization boundary; backend role/farm-scope checks remain authoritative.
- Do not show farm dashboard, operational ledgers, Review Centre, user administration, settings, or host network controls to Workers. Do not grant LAN clients permission to enable/disable the host listener.
- Keep the bottom navigation above device safe-area insets, provide at least 44px form controls and 48px navigation targets, and keep wide records inside their own horizontally scrollable containers rather than causing page-level overflow.
- Scope Worker reporting-only overrides to .app-shell[data-role="WORKER"] and Manager/Administrator farm-workspace overrides to their exact authenticated role selectors. Role-specific navigation must continue to reflect the existing allowed-page matrix; responsive UI never grants permissions. Electron's minimum window size and desktop shell are unchanged.
- Verify phone layouts at 320px, 360px, and 390px in both themes. Test direct deep links, refresh, back/forward navigation, login/logout, report drafts, attachment interactions, and incident submission using disposable accounts/data. Do not claim device acceptance from CSS tests alone.

## Worker report composer modal (Issue #355)

- Keep report cards and submission history on the Worker workspace page. Selecting a report type opens its existing form in the shared `Modal`; do not render the full composer inline.
- Reuse the current `MyReportsPage` handlers and contracts for draft recovery, create/submit idempotency, evidence attachments, comments and submission history. The modal is presentation only; do not add endpoints or alter backend permissions.
- A dirty form must use the shared modal discard confirmation. Preserve entered values on validation/API errors and block dismissal while a save, upload or submission is running.
- Keep the report-type card list available outside the modal and ensure each card opens the correct report definition. Verify keyboard focus, Escape/close/backdrop behavior, offline draft save, submit/retry reconciliation, and returned-draft editing.

## Worker phone report submission (Issue #316)

- Workers must be able to create and explicitly submit supported reports from the production same-origin browser workspace on a phone connected to the host PC's trusted private Wi-Fi.
- Reuse the existing My Reports form, draft recovery, report submission API, and create/submit idempotency keys. Do not add a mobile-only API or bypass Manager Review.
- A phone can submit only while it can reach the host over the LAN. Offline drafts remain recoverable locally and are not represented as submitted.
- Preserve stable idempotency keys across interrupted requests. Reconcile unknown outcomes against the server before local cleanup; never create a replacement submission merely because the response was lost.
- Backend role/farm-scope authorization, DTO validation, duplicate checks, late-report rules, and submission lifecycle remain authoritative. Submission does not write official farm records.
- On Worker phone widths, present Save draft and Submit for review as full-width, touch-sized actions. Keep submission explicit and retain accessible form labels/validation.
- Test valid and invalid submissions from a phone browser, plus a lost-response retry proving one server submission. Use a disposable Worker account and database; manual device acceptance must be recorded separately from automated tests.


## LAN worker reporting portal (Issue #345)

- The LAN browser workspace for WORKER accounts is a reporting portal, not a copy of the desktop app. Desktop remains the management system, the portal is where Workers report what happened, and the Review Centre decides which submissions become official records.
- Build it by extending the existing Worker workspace (`MyReportsPage`, the Worker-only shell and the `/api/v1/submissions` workflow). Do not add a second router, auth flow, backend, database, ORM or API style, and do not embed the desktop shell.
- The backend decides which report types an account may submit: `ReportTypes` is the single source of truth, it is returned as `reportTypes` by `GET /api/v1/submissions/references`, and report create/save reject any type outside it with `INVALID_REPORT_TYPE`. Renderer cards are presentation only.
- Changing which roles may submit which report types is a permission change and needs explicit owner approval. Today every submitter role may submit every type in `ReportTypes.ALL`.
- Submitting never writes official records. Workers see only their own submissions. Workers are default-denied on every `/api/v1` route except the allow-list in `AuthFilter.workerEndpoint`; add a route to that list only with owner approval and a matching negative test.
- The route and authorization matrix lives in `docs/lan-worker-portal.md`. Update it in the same change as any route, role or report-type change.
\n\n## Factory reset security boundary (Issue #360)\n\n- Factory reset is an explicit exception to normal transaction-voiding retention rules and is available only to the original Main Administrator, identified by `user_roles.is_primary`. Prevent that account from being demoted or suspended while it holds the primary marker.\n- Require password re-entry, a separately enrolled six-digit PIN, persisted rate limiting, and the exact confirmation phrase `RESET POMAS`; enforce every check in Spring Boot, never only in the renderer.\n- Create and validate a fresh SQLite `VACUUM INTO` backup before starting the destructive transaction. A backup failure must leave application data untouched.\n- Clear application records, accounts, sessions, and settings transactionally while preserving `flyway_schema_history`, `app_metadata`, database schema, indexes, and triggers. Do not delete or replace the database file.\n- Recreate any temporarily suspended append-only triggers before commit. Verify foreign-key integrity and rollback on any failure.\n- Test only with isolated disposable SQLite databases. See `docs/factory-reset.md`.\n

## Inventory purchases and supplier attribution (Issue #385)

- Keep feed purchases on FeedService and its FIFO ledger. Generic DRUG, VACCINE and SUPPLY purchases use the inventory purchase endpoint.
- A generic inventory purchase must atomically create exactly one RECEIVE movement and exactly one linked expense. Store supplier and total purchase cost on the movement; store supplier on the expense. Use DRUGS expense category for DRUG and VACCINE, OTHER for SUPPLY.
- Manual expense records may optionally reference an active supplier from the same farm. Validate supplier ownership in Spring Boot; renderer selectors are not authorization.
- Never create a second expense in the renderer or from a follow-up refresh. Verify rollback leaves neither the movement nor expense if either write fails.


## Daily Work feed consumption chart (Issue #387)

- The Daily Work feed chart shows feed quantity issued on each date for the selected batch and feed type. Do not plot a cumulative running total.
- Aggregate multiple usage entries for the same feed type on the same date. Keep feed types and their configured units separate; never combine unlike units.
- Preserve missing usage dates as gaps and do not synthesize zero-usage records. Keep the chart's date range bounded by the existing 366-day limit.
- Verify the pure daily aggregation helper with tests covering distinct daily quantities, same-day aggregation, feed-type isolation, and missing dates.

## Farm report feed usage aggregation (Issue #386)

- Farm-wide date-range reports must aggregate feed usage across all batches with the shared FIFO calculator and preserve unknown opening-stock cost semantics.
- Never call a batch-scoped feed cost or usage-unit lookup with a null batch ID. Keep farm-wide and batch-specific aggregation paths explicit.
- Add regression coverage that imports historical feed usage, then requests a farm report for a date range containing that usage. Verify quantity, unit comparability, known cost and unknown-cost handling without changing feed FIFO history.


## Manager and Administrator phone browser workspace (Issue #406)

- The production same-origin browser workspace supports authenticated MANAGER and ADMINISTRATOR sessions from 320px wide. This is separate from the installed Electron window, which retains its 1100×650 minimum and desktop shell.
- Reflow the existing role-filtered sidebar into a horizontally scrollable bottom navigation with touch-sized destinations. Keep Account and Sign out reachable; do not drop destinations merely because the viewport is narrow. Preserve the existing hash router and active-page state.
- Keep Manager and Administrator access rules unchanged. A responsive layout is presentation only; backend role checks and the existing allowed-page matrix remain authoritative.
- Stack form grids, keep page tabs horizontally scrollable, contain wide tables in their own scroll regions, respect device safe-area insets, and prevent document-level horizontal overflow.
- Verify both roles at 320px, 360px, and 390px in light and dark themes. Exercise every navigation destination permitted by the existing role policy, deep links, refresh, back/forward, Account, Sign out, forms, dialogs, and long tables using disposable accounts/data. Test the browser workspace, not a resized Electron window.
- Keep the Worker phone navigation and its restricted reporting-only routes unchanged. See docs/responsive-layout-audit.md and docs/frontend-navigation.md.


## Multi-step modal submission guard (Issue #411)

- Keep the implicit-submit guard on a wrapper outside `ValidatedForm`, not on the form itself. It must intercept Enter/native submit attempts before `ValidatedForm` runs whole-form validation or invokes the creation callback.
- Earlier wizard steps validate only their visible controls and advance to the next step; only the final review step may invoke the existing submit callback. Preserve textarea Enter as a newline and keep modal discard/recovery behavior unchanged.
- Cover the combined `ModalForm` + `MultiStepForm` event path in `Modal.test.jsx`, not only the wizard component in isolation. See `docs/multi-step-forms.md`.

## Numeric input and chart formatting (Issue #412)

- Render quantity, count, weight, and monetary entry fields with the shared `NumericInput` component. It displays grouped thousands separators when not being edited, but emits an ungrouped numeric string to existing form state and API conversion code. Never store commas or formatted strings in domain/API values.
- Preserve decimal precision and each field's min, max, step, required, and disabled constraints. Shared form validation must apply numeric constraints to formatted text controls.
- Format numeric chart axis ticks and tooltip values with `formatChartNumber`; keep money charts on the configured-currency formatter. These are presentation-only changes. See `docs/charting-and-analytics.md` and `docs/numeric-formatting.md`.



## History and activity visibility audit (Issue #415)

- Keep the current record-visibility map and ranked findings in `docs/history-activity-visibility-audit.md`.
- A label such as “Recent” must match the actual query window; date windows use the farm's IANA timezone and inclusive business dates.
- Daily Work history must use the existing batch-scoped daily-record list contract, remain bounded, and distinguish missing days from zero-activity days.
- Inventory purchase history must reuse the existing inventory movement ledger. A purchase is already one RECEIVE movement plus one linked expense; never add a duplicate purchase ledger or expense.
- Audit history remains append-only and read-only. Any future full-history screen must be farm-scoped, permission-checked, and bounded/paginated by the backend.


## Theme-aware chart hover tooltips (Issue #413)

- Every Recharts `Tooltip` must render the shared `ChartTooltip` custom content. Do not leave the default Recharts tooltip active on any chart type, including scatter charts and ProductionTrendChart (HDP / average-weight trends).
- Keep tooltip surface, border, and text tied to the semantic theme tokens `--panel-raised`, `--border`, and `--text`. Reuse the shared formatter for currency, counts, and units; do not duplicate tooltip markup or hardcode theme colors in chart components.
- Production trend line dots and active dots must use semantic `--text` for both fill and stroke: dark in light mode, light in dark mode. Never hardcode a single point colour or rely on Recharts defaults.
- Add regression coverage for chart families that previously omitted custom tooltip content. See `docs/charting-and-analytics.md`.


## Standard modal review summaries (Issue #414)

- `ModalForm` review rows must show a field's descriptive label and current value, not the text of every option nested inside its label. When extracting label text, remove nested form controls (including `select`) from the cloned label first.
- For a select, summarize only `selectedOptions`; preserve multi-select selected values, password redaction, checkbox summaries, and existing review/submit behavior.
- Cover this in `Modal.test.jsx` and see `docs/multi-step-forms.md`.

## Dashboard KPI hierarchy (Issue #418)

- Keep the first-screen headline KPI group to seven indicators maximum. The current headline set is total birds, active batches, today's mortality, good eggs, today's revenue, today's expenses, and inventory alerts.
- Preserve all secondary metrics, but move them below the headline group and organize them under descriptive headings. Keep flock/population confidence, bird-type counts, and house capacity in the Flock & facility breakdown; keep profit in the Financial summary.
- Do not remove, recalculate, or duplicate backend-owned values. Retain existing navigation destinations, date semantics, currency formatting, and population confidence labels.
- Add renderer regression coverage for the headline count, secondary group counts, and complete retention of all 18 metrics.
- See docs/dashboard-kpi-hierarchy.md.

## Feed usage ownership and history (Issue #441)

- Feed consumption is a stock transaction and is entered/reviewed only in Feed & Stock → Feed & usage. Daily Work must not expose a second feed-usage write form; it may retain read-only historical feed rows returned by daily-record APIs.
- Keep the existing POST /feed/batches/{batchId}/usage flow as the only write path. The existing feed_usage ledger, FIFO costing, batch cost allocation, expense behavior, audit events, reports, CSV import/export, and Worker daily submissions remain unchanged.
- Feed usage history is read-only, authenticated, active-farm scoped, newest-first, deterministic by usage date/created_at/id, and bounded with a default page size of 20 and maximum of 100. Batch, feed type, and inclusive date filters are applied in SQL; never fetch an unbounded farm history.
- Successful feed usage mutations refresh both the recent usage list and feed inventory. Failed requests must not be added optimistically to history. Do not deduplicate identical legitimate transactions.
- Quick actions route to Feed & Stock → Feed & usage and open the same form with the selected active batch context. Do not create a second form or alternate API path.
- Verify history scope, filters, ordering, page bounds, and UI loading/empty/error/success refresh states using disposable farm data only. Never reset or seed the real Grantino farm database.

## Daily operations analytics T-layout

- The Daily Operations analytics wrapper must span the full width of its parent page grid; do not let the page's two-column grid constrain analytics to its first column.
- Keep Reporting period full-width above Daily feed consumption and Mortality trends.
- Use explicit grid areas and compact, consistent row/column gaps so implicit grid tracks cannot create empty corner space. At narrow widths, stack in reporting-period, feed, mortality order.
- Keep the date-range control and chart data behavior unchanged; this is a layout-only adjustment. See docs/charting-and-analytics.md.


## Incomplete batch financial visibility

- Keep all authoritative batch/farm cost calculations in `FinancialCalculationService`; the renderer only formats backend-returned totals and status.
- When costs are incomplete, expose the exact known-cost subtotal and never present it as a confirmed total. The batch dashboard may show the subtotal with a trailing plus sign.
- A minimum loss is valid only when recorded revenue is complete and known costs already exceed it. Calculate it as known costs minus revenue; never show a provisional profit.
- FIFO feed consumption from unpriced opening-stock lots must remain unpriced. Expose the quantity attributable to those lots separately when available; never infer a price for opening stock.
- Reports must carry the same backend financial position as the dashboards. See `docs/calculations.md`.


## Historical sales CSV import

Sales CSV imports use `SalesHistoryCsvImportService` and the existing `EggManagementService.addSale` / `BroilerProductionService.addSale` methods for every write. The template supports EGG, BROILER, and TURKEY sales, uses historical `sale_date`, requires a stable farm-unique `external_reference`, and accepts naira prices converted to integer kobo. Preview validates batch/type/date references, dated egg availability, bird population, duplicate references, and below-target bird-sale confirmation. Exact reference-and-content retries are skipped; a reused reference with changed content is rejected; similar sales with different references are warnings only. Confirmed imports are chronological and atomic, including normal customer creation, production ledgers, common sales, pricing, SOLD lifecycle, and audit side effects. Do not add payment fields until the Sales domain actually supports them.
