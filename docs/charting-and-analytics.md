# Charting and analytics

Charts are presentation views over existing Spring Boot responses. They do not write calculated values or replace backend calculations. Keep date boundaries inclusive and preserve the meaning and units of each source field.

## Current chart placement

- **Dashboard:** daily sales and expenses over a selectable 7, 30, 90 day, or custom period, plus a current live-bird distribution by poultry type, house, or batch. The dashboard distribution uses the dashboard's current population totals; period activity comes from the farm report endpoint.
- **Flocks:** grouped batch population outcomes and a horizontal current-bird comparison by house. Keep event series grouped rather than stacked: transfers and physical count adjustments mean mortality, culling, sales, and current birds do not form a simple composition.
- **Daily work:** daily feed usage by one selected batch and feed type is displayed as a line chart, matching the Mortality Trends chart style (not a cumulative running total), plus daily mortality for explicitly selected batches. Aggregate multiple entries for the same feed type on the same date, but never combine feed quantities across units. Preserve dates with no recorded usage as gaps rather than synthetic zeroes. Date requests are limited to 366 days and at most eight batches are shown for mortality comparison.
- **Production:** the backend production trend remains authoritative for HDP and meat-bird average weight. Additional charts compare good/cracked eggs, and show meat-bird age versus recorded average weights. The weight-band view counts records by their recorded average; individual bird weights are not stored. Egg size and grade charts are not supported by the current schema.
- **Feed & Stock:** current stock is compared only within one selected unit. Movement charts derive historical on-hand balances from the selected item's movement ledger and current balance; receipts, issues, and waste remain distinct.
- **Sales & Money / Reports:** daily sales and expense comparisons, expense category share, and revenue less expenses. The latter is explicitly not labeled profit because the daily chart input does not allocate bird costs. House or batch filtering excludes farm-level expenses, which have no batch/house attribution.

## Data and presentation rules

- Fetch only existing report, daily-record, inventory-movement, egg, and weight data through the renderer API client. Do not create demo series or synthetic zero days.
- Preserve missing event dates as gaps where a line represents recorded events. A blank series uses the shared empty-state component. Financial charts must also show the empty state when the selected metric has no non-zero source transactions; do not render a flat zero line or zero-only category slice merely because zero-value rows exist. Revenue emptiness is based on sales, expense emptiness on expenses, and revenue-less-expenses is meaningful when either source has recorded activity.
- Aggregate integer minor units for chart values, and format currency through the application's money formatter. Never persist chart totals.
- Keep filters contextual to the chart and show the active date window. Keep unlike units in separate series or provide an explicit unit selector.
- Every legend item within one chart must have a distinct colour. Use the shared generated HSL series-colour helper for every multi-series chart, including fixed-size comparisons, so theme tokens or future palette edits cannot collapse two legend colours. Dynamically sized series must also generate additional hues and must never cycle a short palette.
- Use the shared chart panel, tooltip styling, and responsive grid. Ensure charts fit narrow windows and have readable labels and legends.
- If the chart requires data the current API/schema does not provide, omit it or clearly describe the available proxy. Do not infer egg grades, per-bird weight distributions, or attributable profit from aggregate data.

## Backend query notes

The current implementation reuses bounded report and daily-record requests, production trend endpoints, and the inventory movement ledger. Farm report date-range responses provide dated sales and expenses plus current population snapshots. Daily records provide dated mortality and feed use. Production trend endpoints preserve historical population/growth calculations. Inventory movements are append-only and the current stock balance comes from the inventory service. If a future chart needs a farm-wide daily aggregate, add a bounded service/API query rather than fetching every unbounded collection into the renderer.


## Numeric chart labels

- Format numeric axis ticks and tooltip values with the shared `formatChartNumber` helper using the `en-NG` locale, including thousands separators and up to three meaningful decimal places.
- Recharts tooltip formatters receive a value and a payload object; `formatChartNumber` must ignore non-numeric precision arguments. Accept only integer precision values from 0–100; fall back to three digits for non-integers or out-of-range values.
- Financial chart axes and tooltips continue to use the configured-currency money formatter. Formatting is display-only; chart source values and calculations remain unchanged.


## Theme-aware chart hover tooltips

- Every Recharts chart must use the shared `ChartTooltip` custom content component, including scatter charts and the Production page HDP / average-weight trend charts.
- The shared tooltip uses semantic theme tokens (`--panel-raised`, `--border`, and `--text`) for light/dark consistency. Preserve chart-specific formatting by passing the existing formatter to `ChartTooltip`.
- Production trend line dots and active dots must use the semantic `--text` token for both fill and stroke: dark points in light mode and light points in dark mode. Do not hardcode a single colour or rely on Recharts default point fills.
- Regression tests should cover chart families that previously used the default tooltip.


## Daily operations analytics T-layout spacing

- Keep the Daily Operations analytics wrapper spanning the full width of its parent page grid; a two-column parent grid must not constrain the analytics grid to its first column.
- Keep the Reporting period panel full-width above Daily feed consumption and Mortality trends.
- Use explicit grid areas for the three panels so the two chart panels remain aligned directly below the reporting-period panel; do not allow implicit grid placement to create empty tracks or large corner gaps.
- Keep the vertical gap between the report-period panel and chart row compact and consistent with the horizontal chart gap. At narrow widths, stack the panels in report-period, feed, mortality order.
