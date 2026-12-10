# History, recent records, and activity visibility audit (Issue #415)

## Scope and method

This audit maps where users can review records after entry. It covers the current React renderer and the existing API contracts; it does not change backend retention, transaction correction, authorization, or audit immutability rules.

The issue was opened without a description or acceptance criteria. Findings below are based on the current `main` implementation and are intentionally separated from proposed follow-up work.

## Current visibility map

| Record area | Current review location | Visibility notes |
|---|---|---|
| Daily notes, feed usage, mortality, culling, and water | Daily Work → Daily record; select a batch and date | The page displays the selected day's saved record. The API also exposes `dailyApi.list(batchId, from, to)`, but the page does not provide a browsable multi-day history table. Mortality and culling are recorded through separate forms and are represented in the daily/population records. |
| Population count adjustments | Flocks → Batch dashboard | Dedicated append-only physical-count adjustment history is visible for the selected batch. |
| Batch lifecycle and houses | Flocks → Batches / Houses | Batch rows remain visible, including historical/cancelled statuses; house details expose related batch history. |
| Feed purchases | Feed & Stock → Purchases | Farm-scoped, newest-first purchase history is displayed. Opening-stock history is separate by design. |
| Feed usage and remaining stock | Feed & Stock → Feed & usage | Feed consumption is entered and reviewed in one farm-scoped, newest-first history backed by bounded server-side pagination. Daily Work may display feed rows from a selected daily-record response as read-only historical context. The existing FIFO ledger remains authoritative. |
| Non-feed inventory purchases and movements | Feed & Stock → Other stock → Inventory item → View; or movement form after selecting an item | A movement history can be opened for an individual item. There is no farm-wide movement/purchase history table on the page, so users must know which item to open to trace a purchase. |
| Health, drugs/treatments, vaccinations | Health | Three separate history tables share a selected batch. Historical batches can be selected. |
| Egg collections and egg sales | Production → Egg production | Separate date-range tables; good/cracked egg quantities and sales remain distinct. |
| Meat-bird weights and bird sales | Production → Weight & growth | Separate date-range tables for weights and sales. |
| Customer sales | Sales & Money → Sales ledger; customer details drawer | The common sales ledger is visible, and each customer drawer includes that customer's sales history. |
| Expenses | Sales & Money → Expenses | Expense ledger supports batch filtering. Inventory purchase expenses are linked to the purchase movement by the backend workflow. |
| Audit events | Dashboard → Recent audit activity | The dashboard table shows audit details in a drawer, but its request is explicitly bounded to the current farm date. |

## Findings

### P1 — Dashboard “Recent audit activity” is actually “today's audit activity”

**Evidence:** `app/renderer/src/App.jsx`, `loadDashboard()` calls `auditApi.list(20, today, today)`. The dashboard labels the result “Recent audit activity” in `DashboardPage.jsx`.

**Impact:** Once a farm day changes, yesterday's audit events disappear from this section even though they are still retained. The label suggests a rolling recent window, not a same-day-only view. This is a discoverability/label-contract mismatch, not data loss.

**Recommended follow-up:** Define the intended recent window (for example, the latest seven farm-calendar days), query that inclusive range using the farm timezone, and add a clear “View audit history” destination if a full searchable audit history is required. Do not remove the backend limit or fetch an unbounded audit collection.

### P1 — Daily Work has no browsable multi-day record history

**Evidence:** `app/renderer/src/pages/DailyWorkPage.jsx` renders the selected `dailyRecord` as a one-row “Saved daily activity” table. `app/renderer/src/services/api.js` already defines `dailyApi.list(batchId, from, to)`, but the page does not call it.

**Impact:** Operators can inspect a known batch/date, but cannot scan a period of saved daily records from the Daily Work screen. Mortality, culling, water, notes, and feed observations are consequently harder to review chronologically.

**Recommended follow-up:** Add a batch-scoped, date-bounded history table using the existing list endpoint. Include the business date, birds/population summary, mortality, culling, water, and notes; open a selected row in the existing date-specific view. Preserve gaps as missing records and do not synthesize zero-activity rows. Confirm endpoint ordering and maximum date range before exposing the table.

### P2 — Non-feed inventory history is item-first, not farm-wide

**Evidence:** `app/renderer/src/pages/FeedStockPage.jsx` loads movements for a selected item and shows them in the item drawer or below the movement form. `inventoryApi.listMovements(itemId, asOf)` already supports omitting `itemId`, but the page does not use that mode for a general history table.

**Impact:** A user reviewing purchases across drugs, vaccines, and supplies must open items one by one. This makes supplier/purchase traceability less discoverable as the inventory grows.

**Recommended follow-up:** Add a farm-wide newest-first inventory movement history to Other stock, with item, date, movement, quantity/unit, reason/source, batch, and purchase cost/supplier where returned by the existing API. Keep per-item history available. Do not create a second purchase ledger or duplicate the linked expense.

### P2 — Audit history has no dedicated browsing destination

**Evidence:** The dashboard requests at most 20 audit rows for today's farm date. The UI opens immutable before/after snapshots in a drawer, but the navigation map has no dedicated audit-history page.

**Impact:** Older events cannot be browsed from the dashboard, and a user cannot filter the audit trail by date/entity/actor from a dedicated screen.

**Recommended follow-up:** Treat this as a separate bounded-history feature after the recent-window behavior is agreed. Any filters/pagination must be enforced by the backend, remain farm-scoped and permission-checked, and preserve append-only audit records.

## Areas with existing history coverage

- Health records, drug/treatment records, and vaccination records each have a history table and shared batch context.
- Egg collections, egg sales, meat-bird weight records, and bird sales have separate tables controlled by the production date range.
- Feed purchases have a dedicated newest-first history; opening feed stock is deliberately shown separately. Feed usage has its own bounded newest-first history and entry form in Feed & Stock → Feed & usage.
- Sales and expenses have dedicated ledgers; customer details show customer-specific sales history.
- Physical population adjustments and house-related batch history are visible from Flocks.
- Audit rows expose details and snapshots without editing the immutable source events.

## Recommended implementation order

1. Correct the dashboard's “Recent” label/query contract and add coverage for a multi-day window.
2. Add a bounded multi-day Daily Work history using the existing `dailyApi.list` endpoint.
3. Add farm-wide inventory movement history using the existing `inventoryApi.listMovements()` contract.
4. Plan a dedicated, backend-paginated audit history only if the owner wants deeper filtering than the dashboard's recent view.

## Verification checklist for follow-up implementation

- Test date boundaries using the farm's IANA timezone, including month/year rollover and daylight-saving transitions where applicable.
- Verify history is scoped to the selected batch or farm and never mixes records from a previously selected context.
- Distinguish loading, API failure, empty history, and a filtered period with no matching rows.
- Confirm a successful write refreshes the relevant history; failed writes do not.
- Confirm history views are read-only and do not expose destructive actions for posted records.
- Preserve void/reversal and append-only audit semantics. Never delete or rewrite posted farm transactions to make history look tidy.
- Test with disposable farm data and include empty, one-record, and multi-record histories.


## Issue #441 — Feed usage single workflow

Feed consumption entry and review now belong to Feed & Stock → Feed & usage, beside feed types, purchases, and stock. Daily Work no longer offers a second feed-usage write form. Its daily-record response and read-only historical feed summary remain available so existing daily records, reports, worker submissions, audit history, and exports are not discarded.

The Feed & usage page requests the latest 20 entries by default. Batch, feed type, and date-range filters are sent to the backend; pagination is bounded and ordered by usage date, creation timestamp, and transaction ID descending. The read-only endpoint joins usage to batches and feed types within the active farm. It does not create a new ledger or alter FIFO costing. Successful usage writes refresh both the usage history and stock summary through the existing mutation event.
