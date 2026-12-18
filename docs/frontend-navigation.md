# Frontend navigation refactor

## Top-level pages

1. Dashboard: farm metrics, attention items, and recent audit activity.
2. Flocks: batch dashboard, batches, houses/pens, and bird-cost controls.
3. Daily Work: daily records, mortality, culling, and water.
4. Feed & Stock: feed definitions, feed usage and recent usage history, purchases, remaining feed stock, suppliers, and non-feed inventory. Feed consumption is recorded and reviewed here against the authoritative FIFO feed ledger.
5. Health: health records, drugs, and vaccinations.
6. Production: layer egg workflows and broiler weight/growth and sales workflows.
7. Sales & Money: customers, the common sales ledger, and expenses.
8. Reports: farm and batch reports and exports.
9. Import / Export: supported customer/supplier CSV imports, planned historical batch import, and entry points to supported farm/batch report exports.
10. Settings: farm profile, farm defaults, configuration, account, backup, pricing, and Manager-only network access controls.

## Routing behavior

- The current page and subpage are stored in the URL hash, for example `#daily-work/mortality` or `#feed-stock/suppliers`.
- Back/forward and direct hash navigation are supported.
- The saved start page is applied after application settings load, unless the app is opened with an explicit route hash. Import / Export is a routable destination but is intentionally not an available saved start page; the saved start-page allow-list remains aligned across Settings, backend validation, and the database constraint.
- Daily Work has separate Daily record, Mortality, Culling, and Water tabs. The Daily record tab uses one selected batch/date for notes and water. Historical feed usage remains visible in the daily-record response where applicable, but new feed transactions are entered only in Feed & Stock.
- Health has separate Health records, Drugs & treatments, and Vaccination tabs. All three tabs share one Health-page selected batch, chosen outside the record-entry modals. Changing a form batch only changes the target of that new record; it must not change the history context. Opening Health or changing its selected batch loads all three histories for that batch. Successful health-history CSV imports invalidate the visible Health history, and returning to Health always loads current records.
- Feed & Stock has separate Feed & usage, Purchases, Other stock, and Suppliers tabs. The Feed & usage tab manages feed types, stock visibility, feed consumption entry, and recent feed usage history. Purchases includes the purchase form and a farm-scoped, newest-first history of recorded purchases; opening stock remains a separate ledger. Purchases includes the purchase form and a farm-scoped, newest-first history of recorded purchases; opening stock remains a separate ledger.
- Supplier records are loaded and managed through the existing supplier API; feed purchases can reference a registered supplier.
- The connection indicator probes the backend health endpoint and refreshes periodically. It reports healthy status only when the backend responds successfully and reports a valid database schema.
- The API base can be configured with `VITE_API_BASE_URL` or the desktop bridge's `getApiBaseUrl`. The production browser workspace is served by Spring Boot and uses its own origin for same-origin API requests; Vite development keeps its explicit loopback API fallback.
- Keyboard shortcuts are centrally registered in `app/renderer/src/utils/keyboardShortcuts.js`. The sidebar and Keyboard shortcuts reference list navigation in the same numeric sequence: Ctrl+1 through Ctrl+8 open Dashboard through Reports, Ctrl+9 opens Import / Export, and Ctrl+0 opens Settings; the next four destinations use Ctrl+Shift+1 through Ctrl+Shift+4 for Alerts & Reporting, My Reports, Review Centre, and User Management. Ctrl+K opens Quick actions, and Ctrl+F focuses the current page record search when one exists.
- Shortcuts are ignored while typing in inputs, textareas, selects, content-editable elements, or during IME composition. Modified navigation uses the physical number-row key codes so shifted symbols on different keyboard layouts do not change the destination. Ctrl+N and Ctrl+S are intentionally not intercepted because they are native commands without a single safe app-wide meaning. Alt+number shortcuts are avoided because they may conflict with operating-system menu behavior.
- Escape remains owned by the active modal, drawer, or menu so dirty-form confirmation and focus restoration continue to work. The top-bar Keyboard shortcuts reference documents active shortcuts. Navigation remains usable without shortcuts and adds no dependency.
- Only the active page/tab sections are mounted. The backend remains the source of truth for farm calculations and records.

The top-level page components live under `app/renderer/src/pages/`. Shared form state and API handlers remain in `App.jsx` and are exposed through `FarmManagerContext`; future cleanup can move domain-specific state/handlers into focused hooks.


## Farm dashboard presentation
- Keep the dashboard focused on farm status, attention, and recent activity. Do not render a second page-level Quick actions grid; task shortcuts belong in the single global Quick actions menu in the top bar.
- The global Quick actions menu is the single entry point for common tasks: daily record, mortality, culling, feed usage, egg collection, vaccination, health event, feed purchase, sale, expense, inventory item, and stock movement. Feed usage routes to Feed & Stock → Feed & usage and opens the same form used by that page. Show batch-dependent actions only when a compatible active batch is available. Egg collection is available whenever an active Layer batch exists; prefer the selected active Layer batch, otherwise use the first active Layer batch and route with that batch ID. Show feed and inventory actions only when their required active records and stock exist.
- Quick action routes must preserve the batch context actually used by the workflow and open the existing form. Do not create duplicate forms, duplicate business logic, or alternate API paths for quick actions.

- The farm dashboard provides the shared reporting-period selector used by farm and batch reports. Preset dates are derived from the farm's IANA timezone and the active application date-format preference.
- The dashboard labels its current population/stock date separately from the selected activity period. Current birds, house occupancy, and feed stock are not filtered by a historical activity range.
- Business dates are parsed as calendar components, not as UTC instants.
- Total birds, revenue, and profit are primary metrics. Other KPIs remain visible but use a quieter visual treatment.
- Feed and attention panels share the available dashboard width and stack at narrower supported widths; neither panel truncates its content to force equal heights.
- Dashboard currency values use the existing `formatMoney` utility and farm currency. This presentation change must not alter backend calculations or financial values.

## Farm-worker form usability

- Money fields are entered in naira (₦), not kobo. The renderer parses the input string into integer kobo before sending the existing backend API payload; no floating-point money arithmetic is used.
- Supported text, numeric, and textarea fields use concise placeholders as their visible names; associated labels remain available to assistive technology. Date/time, file, and other controls without reliable placeholder support retain visible labels. Required prompts must remain explicit.
- Batch creation and feed purchases select registered suppliers by name instead of asking operators to type database IDs.
- Tables, table headings, navigation labels, and keyboard shortcut hints use readable text sizes intended for the 1366×768 desktop target.
- The shell name and initials are derived from the saved farm profile.
- Signed-in theme preferences are changed in Settings → App, appearance & account. The top bar shows connection and local-first status without duplicating appearance controls; the pre-authentication screens retain their theme selector.
- All ten page templates use shared hierarchy, spacing, table, form, and interactive-state styles. Page-specific layouts preserve each module's existing backend-driven content and do not synthesize report or chart data.


## Single collapsible navigation

- One sidebar contains the ten existing top-level destinations. Do not render a second activity rail with duplicate destinations.
- A dedicated collapse/expand button remains visible in both sidebar states, uses a state-specific panel icon, accessible name, tooltip, and keyboard focus treatment, and switches between a labeled sidebar and compact icon rail. The Pomas mark remains branding rather than a hidden hover control.
- The compact-mode preference is stored locally in renderer localStorage under `pomas:sidebar-collapsed`; it does not require a backend request or network access.
- The active page and subpage remain encoded in the URL hash when the sidebar is collapsed or expanded.
- Account opens the existing Settings → App, appearance & account section. Settings remains available in the main navigation.
- Keep the renderer canvas aligned with the supported 1100×650 desktop minimum; narrower browser viewports are unsupported diagnostics and must not trigger a phone-style shell.

## Theme selector accessibility

- The theme selector uses its visible “Theme” label as its accessible name through the wrapping label element; do not add a competing `aria-label`.
- Keep the selector keyboard-operable and retain readable label/control contrast in light, dark, and automatic themes.


## First-run farm dashboard

- A genuinely empty farm shows an actionable setup sequence instead of a dashboard full of unexplained zeros: create a house/pen, create a batch, set up and record feed, then enter daily records.
- Each action navigates to an existing page/tab using the local hash router. No route dependency or backend feature is added.
- The empty state is inferred from the absence of houses, batches, calculated bird/financial/egg activity, feed types, and audit events. A zero metric by itself does not trigger it.
- No sample or demo data is inserted. Existing/populated farms retain their normal dashboard.


## Dashboard invalidation after mutations

- Successful write requests from the shared API client emit one `pomas:data-mutated` browser event containing the request path and method. Failed writes and read requests do not emit it.
- The app shell filters those events to farm, batch, feed, health/operations, production, inventory, sales, expense, pricing, and farm-setting endpoints, then refreshes farm dashboard metrics, attention items, audit activity, reports, and the selected batch dashboard.
- Dashboard refreshes must not depend on unrelated collection lengths. The mutation event is the invalidation signal; dashboard/report GET requests do not emit mutation events, preventing refresh loops.
- Vitest covers both successful-write event emission and dashboard/attention reload after a relevant mutation. Runtime validation should include mortality, culling, feed use/purchase, egg collection/sale, health/vaccination, inventory movement, sales, expenses, and relevant settings.


## Actionable dashboard attention items

- Alerts with known routes render as keyboard-accessible buttons. Alerts with missing required identifiers or an unsupported type remain readable but are not clickable.
- Supported destinations: missing daily record → Daily Work / Daily record; high or recently increasing mortality → Flocks / Batch dashboard; unusual feed consumption → Daily Work / Daily record; declining meat-bird weight → Production / Weight & growth; vaccination due → Health / Vaccination; production drop → Production / Egg production; batch nearing sale → Production / Weight & growth; low feed → Feed & Stock / Purchases; low/insufficient inventory → Feed & Stock / Other stock; rising expenses → Sales & Money / Expenses; falling revenue → Sales & Money / Sales; overdue backup → Settings / Backup & restore.
- Alert context is encoded in additional hash-route segments (batch ID, feed type ID, inventory item ID, and/or business date). The route resolver continues to use the first two segments for page and tab selection; the app reads only allow-listed context keys and pre-fills the corresponding form state.
- On direct application startup with a contextual alert hash, a valid batch ID from the hash takes priority over the remembered/default batch while farm data loads, so the selected batch remains aligned with the alert.
- Backend feed-stock alerts expose `feedTypeId`; low and insufficient inventory alerts expose `itemId`. Display names are not used as database identifiers. Insights also expose detection date, metric, rule/threshold explanation, suggested action, and current house attribution for batch-scoped alerts.
- Successful writes emit the shared mutation invalidation event. Relevant mutations refresh farm dashboard metrics, attention alerts, audit activity, reports, and the selected batch dashboard.
- When the right-hand Attention panel is collapsed, its expand control displays the current actionable alert count in place of the chevron; it remains keyboard accessible and expands the panel on activation.
- Vitest covers all supported alert mappings, missing/invalid context, encoded context parsing, and a dashboard-to-daily-record navigation with batch/date prefilled. Backend integration tests assert that stock alerts include their navigable IDs.


## Light-theme IDE shell tokens

- The sidebar, workspace, cards, hover states, focus ring, tabs, and scrollbar use dedicated semantic tokens.
- Every shell token used by navigation and page tabs has an explicit light-theme value. Keep these values readable against the light surfaces and preserve a visible keyboard focus indicator.
- CSS tests verify token presence and selector usage without depending on formatting or whitespace.


## Getting-started checklist and contextual help

- The dashboard uses a persistent, dismissible getting-started checklist after the farm has moved beyond the completely empty first-run state. Checklist completion is derived from current houses, batches, active feed-type setup, and positive feed stock reported by the backend dashboard; it is not inferred from house creation alone.
- The checklist disappears automatically when every setup task is complete. Dismissal is stored as a renderer preference only and never changes farm records. No demo records are created.
- The application shell shows concise purpose, primary workflow, and a relevant next action for each of the ten top-level pages. Actions use existing local hash routes and remain usable offline.
- Keep help copy short and actionable. Empty states should tell the operator what to do next rather than presenting unexplained blank tables.
- Vitest covers checklist completion/dismissal and page-help route actions. Runtime review should inspect the dashboard with a clean disposable farm, a partially configured farm, and a fully configured farm, plus help on every top-level page.


## Guided product tour

- The persistent page guide includes a Start guided tour action that launches an interactive spotlight walkthrough.
- The walkthrough covers all ten top-level destinations and their operational tabs using the existing hash router.
- Users can navigate backward or forward, skip or close the tour, press Escape to exit, and use the arrow keys.
- The tour works offline and adds no dependency or demo records.

## Guided workflow library

- The desktop Help menu and contextual page guide expose a searchable, category-filtered library for common workflows: batch creation, feed setup/purchase, mortality, egg collection, and sales.
- Task walkthroughs navigate to real app screens and explain the steps, then summarize the workflow and offer a deliberate "Try with farm data" action.
- Current walkthroughs are instructional, non-persisting practice. They do not seed records, populate live forms, call write APIs, or submit data. They do not claim to provide an isolated demo database. See `docs/guided-learning.md`.
- Any future hands-on demo environment must use a separately configured, disposable backend/database and verify its path cannot resolve to the farm database before writes are enabled.


## Pomas brand and theme system

- Pomas is the product brand. Farm names such as “Grantino” are data from the saved farm profile, not fixed product branding.
- Product-level sign-in and navigation branding must say Pomas / poultry farm management; farm-specific names are shown only in active farm context.
- Both light and dark themes use the Pomas teal-and-gold identity. Light mode uses `#F4F7F9` backgrounds, white surfaces, deep teal `#1A4D5C`, and amber/gold accents. Dark mode uses near-black and charcoal surfaces with gold `#F4B41A` highlights.
- Status colours remain semantically distinct: green for healthy, red for critical/error, and amber for warnings. Gold is not used as small text on white.
- Theme preferences are stored under `pomas:theme`; existing `grantino:theme` preferences are read as a migration fallback.
- Keep theme changes CSS-only; do not introduce CDN fonts, external assets, or network dependencies into the offline desktop renderer.
\n\n## Account sign-out and responsive sidebar\n\n- Settings → App, appearance & account includes a visible Sign out action for the current authenticated session.\n- Sign out calls the existing local auth logout endpoint and returns to the sign-in screen; failures stay visible and do not pretend the session ended.\n- The sidebar collapse/expand button remains available at narrow widths. Expanded mode shows labels and farm context; collapsed mode shows the compact icon rail. The preference persists locally and does not change the current route.\n- Verify sign out, failed sign out, and sidebar collapse/expand at desktop and narrow window sizes.\n

## JSX literal escape regression

- Feed & Stock → Feed types must render the package metadata fields as normal adjacent form controls. Do not place literal `\\n` text between JSX elements; use actual JSX whitespace/structure and CSS layout.
- Fix hard-coded markup artifacts at their source. Do not sanitize arbitrary form values or strip legitimate backslashes entered by farm operators.
- Vitest renders the feed form and verifies the package fields are present without visible literal backslash-n text. Keep the inline form responsive through its existing layout styles and preserve labels for accessible control names.


## Feed applicability controls

- Feed type creation uses independent Layers, Broilers, and Turkeys checkboxes. At least one must be selected.
- Daily Work feed usage options are filtered to active feed types whose `applicableTypes` contains the selected batch type. Changing the batch clears a previously selected feed type if it is no longer applicable.
- The backend remains authoritative and rejects incompatible feed usage even if a client submits a forged or stale selection.
- Farm feed inventory report rows include each feed type's applicability set.


## Dashboard KPI cards (issue #229)

- Use one shared KPI card component for consistent labels, values, optional units, period comparisons, trend/status metadata, and navigation.
- The visual hierarchy is three primary cards (total birds, revenue, profit), followed by quieter operational/financial cards.
- KPI values are display-only projections of the farm dashboard API. The renderer must not calculate totals, rates, or trends.
- Only show a comparison when the backend explicitly supplies both comparable values and the actual period labels. Never compare lifetime totals with daily values or infer a trend from the current value.
- Undefined/null values render as an em dash, not zero. Optional comparison/status metadata is omitted when absent.
- Navigable cards are keyboard-accessible buttons and route to the existing destination; non-navigable cards remain non-interactive.
- Current dashboard response does not expose comparable previous-period values. Therefore no percentage/direction comparison is displayed until an authoritative backend contract is added. The aggregate feed quantity is also not a valid farm-wide KPI because feed types may use different units; show feed stock per type in the existing Feed panel instead.
- Dashboard date remains the backend asOf business date, formatted using the saved date preference. Successful writes continue to refresh dashboard data through the existing mutation invalidation flow.


## Reusable record-table filters (Issue #234)

- DataTable provides shared text search and detects applicable date, batch, house, and status fields from the rows already supplied to it. A criterion is shown only when that table has a matching field.
- All selected criteria are combined with AND semantics. Date boundaries are inclusive and business dates are compared as `YYYY-MM-DD` calendar values, not UTC instants.
- Active criteria appear as removable chips; Clear all resets the complete filter set. An empty filtered result is distinct from an empty source table and from a request failure.
- Filter state is stored locally per table caption under `pomas:table-filters:<caption>` and restored when the same list is revisited. This is a renderer preference only and never changes farm records or calls a write API.
- Filtering operates only on rows already returned by each existing API request. The control explicitly reports “loaded records”; it does not trigger additional requests or silently fetch an unbounded result set. Existing endpoints currently return their module collections without a shared pagination/filter contract. Server-side query parameters and bounded pagination must be introduced at the API/repository layer before any large collection is represented as fully searchable; do not imply the local filter searched records that were not loaded.
- Every DataTable using the shared component receives the pattern, including applicable batch/house, operations, feed, inventory, health, production, sales, expenses, and audit tables. Tables without a date/batch/house/status field retain text search only.
- Vitest covers intersection behavior, inclusive date boundaries, no-match results, missing dates, and source-row immutability.


## LAN access

- Settings → Network access is visible to authenticated MANAGER and ADMINISTRATOR roles in the desktop host. It lists validated private IPv4 interfaces and displays the real URL only after the host has verified the served production browser workspace.
- The enable/disable action is performed by Electron main, which rechecks the live Manager session and asks for native confirmation. Browser-only LAN clients cannot change the host listener.
- The desktop window switches to the same-origin browser workspace while LAN mode is enabled and returns to its local renderer when disabled. Other devices access the same-origin app and API through the displayed URL.
- LAN access is disabled by default. See `docs/lan-access.md` for the security boundary and Windows acceptance steps.


## Worker phone browser workspace (Issue #315)

- The production same-origin browser workspace supports Worker, Manager, and Administrator sessions on phone viewports from 320px wide. The installed Electron desktop app retains its 1100×650 minimum.
- Worker phone navigation remains limited to My Reports, Alerts, and Sign out. Manager and Administrator use a separate horizontally scrollable bottom navigation containing every destination allowed by the existing role-filtered sidebar, plus Account and Sign out.
- Role-specific mobile styling is scoped to the authenticated role on the app shell. It does not change the existing hash routes, report payloads, operational data, or backend authorization.
- Manager and Administrator pages use stacked forms, horizontally scrollable tabs, touch-sized controls, safe-area-aware navigation, and horizontally scrollable record tables. Preserve the existing role-filtered destination and action rules exactly.
- Test Worker, Manager, and Administrator browser sessions at 320px, 360px, and 390px in light and dark themes. Confirm role-specific navigation, direct links, refresh, back/forward, sign out, and no document-level horizontal overflow. Test Electron only at its supported 1100×650 minimum and desktop sizes.


## Dismissing dashboard attention alerts (Issue #338)

- Each actionable alert has a separate, keyboard-accessible Dismiss control. Activating the alert body still opens its existing related module; dismissing it must not trigger navigation.
- Dismissal is a local renderer preference stored in localStorage and scoped by farm ID. It is not an operational record, audit event, or change to the alert rule/source data.
- The dismissal identity includes alert type, affected batch/feed/inventory ID, detection/business date when supplied, metric, title, and message. A materially changed/new alert instance can therefore appear again.
- Dismissed alerts are excluded from the Attention panel count and severity-group counts. They remain eligible to be regenerated by the backend; correcting the underlying condition remains the only way to resolve the operational alert itself.
- If browser storage is unavailable or contains invalid JSON, the panel must continue to render and dismiss in memory without crashing. No backend or database write is made for this preference.
- Verify persistence across reloads, farm scoping, independent dismissal, alert-body navigation, and a changed alert identity. Inspect keyboard focus and Light/Dark contrast at 1100×650 and 1366×768.

## Automatic Health history loading (Issue #370)

- Opening Health automatically resolves a missing or invalid history batch selection: prefer the app-wide selected batch when it exists, otherwise the first ACTIVE batch, then the first available historical batch.
- Once a batch is resolved, load Health records, drug/treatment records, and vaccination records together for that batch. Changing the shared Health selector reloads all three collections.
- Keep record-entry modal batch choices independent from the shared history selection. The modal batch determines where a new record is saved; it must not switch the histories being viewed.
- Verify the initial selection with no Health batch selected, the app-wide selected batch preference, fallback to an ACTIVE batch, and reloading after a manual batch change.


## Health CSV import refresh (Issue #371)

- A successful import through `POST /imports/csv/health` invalidates all three Health history collections because the endpoint accepts health, drug, and vaccination modules.
- If Health is currently active, reload Health records, drug/treatment records, and vaccination records for the selected history batch immediately after the successful mutation event.
- Health content is unmounted while another top-level page is active. Do not fetch into an unmounted page or rely on cached arrays; the next navigation to Health must resolve the current batch selection and fetch all three collections again.
- Failed imports must not emit a successful mutation event or trigger a success refresh. Preview requests are read-only and must not invalidate Health history.
- Vitest covers successful import invalidation both while Health is active and while another page is active, including the next-navigation reload.


## Manager and Administrator phone browser workspace (Issue #406)

- On phone widths, MANAGER and ADMINISTRATOR retain their existing role-filtered destination list in a horizontally scrollable bottom navigation. Destinations are not removed to fit the viewport; users can scroll the navigation. Account and Sign out remain available.
- Keep the Worker navigation and permissions separate. The browser role determines which shell is rendered; CSS never grants a route or API permission.
- The same hash router, deep-link behavior, active state, page tabs, forms, dialogs, and existing data flows are reused. Mobile layout changes presentation only.
- Manager and Administrator browser sessions support 320px and above. Electron remains desktop-first at 1100×650 minimum.


## History and recent activity visibility audit (Issue #415)

- The current history coverage and known gaps are documented in `docs/history-activity-visibility-audit.md`. In particular, Dashboard audit activity is currently filtered to today, Daily Work displays one selected batch/date rather than a browsable period, and non-feed inventory movements are currently reviewed item by item.
- Do not claim a complete historical search where a screen only displays its currently loaded or selected records.

## Daily operations analytics T-layout

- In Daily Work analytics, the Reporting period control occupies a full-width panel above the charts.
- Daily feed consumption and Mortality trends occupy the two equal-width columns beneath it, in that order.
- At the analytics grid's narrow-layout breakpoint, all three panels stack vertically.
- Keep the date range shared by both charts. This is a presentation-only layout change; preserve the existing batch selection, feed-type selection, data loading, and chart calculations.


## Feed usage ownership and recent history (Issue #441)

- Feed consumption is entered and reviewed only in Feed & Stock → Feed & usage. Daily Work keeps daily notes, water, mortality, and culling entry; its saved daily-record response may continue to display historical feed usage read-only.
- The Feed & usage tab shows a Record feed usage action and a Recent feed usage table on the same screen. The table is newest-first, defaults to 20 rows, and uses bounded server-side pagination.
- Batch, feed type, and inclusive date filters are applied by the backend and remain scoped to the active farm. The server orders by usage date, recorded timestamp, then transaction ID to make ties deterministic.
- Successful usage writes invalidate and refresh recent usage and inventory. Failed writes do not create history rows. The existing POST /feed/batches/{batchId}/usage path and FIFO ledger remain the only write/costing path.
- Quick actions route to the Feed & Stock form with the selected active batch context. They must not create another form or write path.


## Sales CSV import refresh

- A successful POST /imports/csv/sales emits the shared pomas:data-mutated event. Refresh the common Sales collection, farm dashboard, and reports after that event so the Sales & Money ledger does not remain stale after an import.
- Normal egg and bird sale writes also refresh the common Sales collection. Failed imports and preview requests do not trigger a refresh.
