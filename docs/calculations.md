# Calculations

The backend is the authoritative calculation engine. The renderer displays API results and does not implement independent farm formulas.

## Reporting-period presentation values

For date-range analytics, the backend returns raw period totals and filtered source records. React may derive presentation-only values from those raw totals. Period profit is calculated in the shared renderer reporting utility as integer minor-unit revenue minus integer minor-unit expenses, only when both inputs are safe integers. It is not persisted and does not replace the backend's authoritative financial ledger or domain calculations. Report export formatting receives the same renderer-derived display value so the file matches the screen; it does not recalculate it.

Current/lifetime snapshots remain separate from activity-period totals. Current population, stock balances, and batch-to-date values are not filtered merely because a user selects a historical activity range.

All historical calculations accept an `asOf` business date where the underlying operation supports historical reporting.

## Bird population

```
current birds =
initial birds
- mortality
- culling
- sold
+ transfers in
- transfers out
```

Population is reconstructed from authoritative population events.

Before a reducing event is committed, the service checks the population immediately before that event date. This prevents a record from creating a negative historical flock.

Reference vector:

```
5,000 - 83 - 20 - 70 + 25 - 10 = 4,842
```

## Livability and mortality

For the standard dashboard population vector:

```
livability % = current birds / initial birds × 100
```

Mortality rate is calculated from mortality events against the relevant initial/current flock population according to the service's reporting context.

The calculation layer is covered by unit and integration tests.

## Bird cost accounting

Money is stored as integer minor units. For NGN:

```
₦500 = 50,000 kobo
```

For a population reduction:

```
allocated cost =
carried cost × birds leaving / birds available
```

Integer arithmetic is used. Remainders remain in the carried cost pool until the relevant population is fully allocated.

A batch cost reconciliation is:

```
initial purchase cost
+ attributable additions
+ transfer-in cost
= allocated reduction cost
+ carried cost
```

## Feed inventory and FIFO

Feed quantity is stored as integer thousandths of the configured feed unit.

Feed purchases form cost lots. Usage consumes the oldest available lot first.

For a partial lot:

```
allocated feed cost =
remaining lot cost × quantity consumed / remaining lot quantity
```

A feed purchase creates one farm-level FEED expense. Later feed usage does not create another farm expense. Its FIFO cost is allocated to the consuming batch's bird-cost pool and included once in that batch's financial costs. Farm profit retains the single purchase expense; batch profit uses consumed FIFO cost. Do not add both values to the same farm-wide total.

Feed chronology rules prevent historical inserts from silently changing already-accounted FIFO costs.

## Daily operations

Daily bird count comes from the population calculation for that date.

Water is calculated from recorded containers:

```
water units =
container capacity × container count
```

The UI does not invent a measured volume when the worker only recorded container counts.

## Health and drugs

Health and vaccination records are operational history.

A drug record creates one DRUGS expense:

```
drug expense = recorded drug cost
```

The same drug cost is not charged again when reports are read.

## Hen-day production (HDP)

The backend calculates daily HDP for each LAYER batch:

```
HDP % = total eggs collected on the date (good + cracked)
        / live layer birds on that date × 100
```

The numerator is eggs collected that business date, including cracked eggs; the denominator is the historical live-bird population calculated for that same date. For example, 850 eggs collected with 1,000 live layer birds gives 85.00%. The trend endpoint returns a point for each calendar date. A date without an egg collection has a null value and is displayed as a gap, not as zero. The renderer must display this backend result and must not recalculate the population or HDP.

## Layer egg production

```
total collected = good collected + cracked collected
good remaining = good collected - good sold
```

Cracked eggs are not sellable inventory.

### Crate conversion

The farm's configured crate size is used at sale time:

```
sold eggs = crates sold × crate size
```

The sale stores the crate size used at that time.

### Egg sale amount

```
sale amount =
sold eggs × price per crate / crate size
```

Money remains integer minor units.

Back-dated sales are validated against the chronological egg ledger so a sale cannot create a negative historical sellable balance.

## Meat-bird weights and growth

Weight records store total sample weight in grams and sampled bird count.

```
average weight = total sample weight / sampled birds
```

For the batch-level live biomass summary:

```
current live biomass =
current live birds × latest average weight

starting live biomass =
initial birds × first recorded average weight

live-weight gain =
current live biomass - starting live biomass
```

## FCR

The authoritative meat-bird FCR is:

```
FCR = feed consumed (kg) / live-weight gain (kg)
```

Known vector:

```
400 kg / 200 kg = 2.0
```

If live-weight gain is zero or negative, FCR is undefined and the API returns null.

Each feed type has an optional `kg_per_unit` conversion factor. Feed consumed in a configured unit is converted using `entered quantity × kg_per_unit` before FCR is calculated. Kilogram units always use a factor of 1. Other units with unknown conversions are not guessed: if a batch has any feed usage whose conversion is unknown, converted feed kilograms and FCR are undefined (`null`, displayed as —). If there are no feed usage records, converted feed kilograms and FCR are also undefined.\n\nConversion factors are configured explicitly in Feed management. For example, a confirmed 25 kg bag uses `25 kg per bag`. Existing bag and other non-kg feed types migrate with no assumed factor; their historical quantities, purchase records, FIFO allocations, and costs remain unchanged. Updating a feed type conversion is audited and changes how its historical usage is interpreted for FCR, so operators should only enter a verified package weight.

## Meat-bird sales and revenue

Broiler and Turkey population reductions are recorded as separate SOLD population events, one for each bird-sale transaction.

```
sale revenue = quantity × price per bird
current birds = initial birds - mortality - culling - sold + transfers in - transfers out + physical-count adjustments
```

A partial sale reduces calculated population but does not change the batch status while any birds remain. Multiple sales retain independent dates, quantities, unit prices, customers, totals, common-ledger rows, and audit records. The active Broiler or Turkey batch transitions to SOLD only when its calculated current population reaches zero. An attempted sale above the population available on its business date is rejected atomically; the population event, type-specific sale, common-ledger row, customer creation, pricing/margin writes, and audit history must not be partially committed. LAYER batches are not eligible for bird sales.

## Pricing and margins

Actual margin:

```
margin % =
(sale revenue - attributable bird cost)
÷ sale revenue × 100
```

Target price for a target margin:

```
target price =
actual cost
÷ (1 - target margin / 100)
```

The backend rounds the required selling price upward to the next whole minor currency unit so currency precision does not undercut the requested margin.

A below-target Broiler sale requires explicit operator confirmation.

## Expenses and profit

Expenses are integer minor currency amounts.

Farm-level expenses have no batch association. Batch expenses carry a batch ID.

Profit is derived from authoritative revenue and cost/expense records rather than stored as a mutable database balance:

```
batch profit = batch revenue - original bird acquisition
               - batch expenses - non-feed attributable additions
               - FIFO feed consumption cost - net transfer cost

farm profit = farm revenue - posted farm/batch expenses
              - original bird acquisition - non-feed attributable additions
```

The farm expense ledger includes the one posted FEED purchase expense and farm-level inventory purchase expenses. Batch financials attribute FIFO feed consumption instead of charging the farm-level feed purchase again. Farm-level inventory purchases are retained once; a batch-linked expense is excluded from aggregate totals only when it uniquely matches an already-posted inventory purchase by date, amount, and normalized item name. Source rows are preserved.

Read acquisition cost only from `batches.original_purchase_cost_minor`; `bird_purchases` is its history mirror, not a second cost. Transfer-in and allocated transfer-out costs are netted at batch level and omitted from farm-wide totals because they only move existing cost between batches.

Unknown acquisition or FIFO cost is not zero. The API returns the known subtotal, marks the total incomplete, and leaves confirmed profit unavailable. When recorded revenue is complete and the known cost subtotal already exceeds revenue, the shared financial position also returns a minimum loss equal to known costs minus revenue. This is a lower bound only: additional unaccounted costs can increase the actual loss. If known costs do not exceed revenue, or revenue is unknown, no minimum loss is reported.

Batch feed costing also reports the quantity of feed consumed from unpriced opening-stock lots. Opening balances remain unvalued unless a historical price was actually recorded; the FIFO engine does not infer one.

## Inventory

For non-feed inventory:

```
stock =
received
+ adjustment in
- issued
- adjustment out
- waste
```

Every movement quantity is positive. The movement type supplies the direction.

Stock-reducing movements are rejected when:

```
quantity > current stock
```

Low stock is descriptive:

```
low stock when stock on hand <= reorder level
```

Feed remains on the dedicated FIFO path.

## Dashboard and reports

Dashboards and reports do not duplicate formulas.

The farm report and batch report reuse the same calculation/domain services as the dashboard services. Exporting CSV or PDF therefore does not create a second financial or production calculation path.

## Attention thresholds

Backend-derived attention rules currently include:

- Low feed stock: purchases plus dated opening balances minus usage leave roughly three days of recent usage cover or less
- Insufficient inventory: zero/negative stock
- Low inventory: stock at or below reorder level
- High mortality: cumulative 5% warning, 10% critical; recent 7-day mortality 2% warning, 5% critical
- Unusual feed consumption: same batch/feed type, latest 7 days at least 25% above preceding 7 days; critical at 50%
- Declining meat-bird average weight: latest measurement at least 10% below the preceding measurement, provided the latest is no older than 7 days; critical at 20%
- Rising farm expenses: latest 7 days at least 25% above preceding 7 days; critical at 50%
- Falling farm sales revenue: latest 7 days at least 25% below preceding 7 days; critical at 50%
- Missing daily record: active batch has no record for the requested date
- Vaccination due: active batch is at least 14 days old with no vaccination in the prior 28 days
- Unusual production drop: 20% warning, 30% critical compared with the previous seven-day production period, using good + cracked eggs
- Broiler nearing sale: warning at 35 days, target sale age 42 days, critical at 49 days
- Backup overdue: automatic backup enabled and no recent backup within seven days

These thresholds are centralized in the backend attention service. Each returned insight carries its detection date, affected metric, rule ID/description, explicit threshold context, suggested action, and batch/house attribution when applicable. The renderer does not invent alerts. Financial trends require a non-zero prior-period baseline. Poor FCR is not alerted until a farm-approved age/type benchmark exists; an arbitrary universal FCR target would be misleading.

## Settings and calculation integrity

Settings that affect calculations are audited. Historical records preserve values needed to interpret the record at the time it was created, such as the crate size used for an egg sale.

Changing configuration must not rewrite historical transactions.


## Batch comparison periods

Batch comparison activity metrics use one inclusive reporting range for every selected batch. Feed usage quantities and FIFO costs are calculated only for usage events inside that range, but FIFO valuation must use all purchases, opening lots, and feed usages up to the range end so historical lot consumption remains correct. Unknown costs remain null. Feed quantities may be compared only when every selected batch used the same single configured unit; if one batch used multiple units, its aggregate quantity remains null while its FIFO cost can still be shown. Population and average weight are end-date snapshots; FCR remains the existing batch-to-date backend calculation and must be labeled accordingly. If the period contains no mortality event, egg collection, or feed usage, the corresponding rate/production/feed metric is missing rather than an invented zero.
