# Dashboard KPI hierarchy

## Purpose

The farm dashboard should answer the most important operational questions immediately without presenting every available metric as equally important.

## First-screen indicators

Show no more than seven headline indicators:

1. Total birds
2. Active batches
3. Mortality today
4. Good eggs today
5. Revenue today
6. Expenses today
7. Inventory alerts

These are the farm's headline operating and attention signals. Keep their existing links, formatting, and date semantics.

## Secondary information

Keep the remaining metrics available below the headline group:

- **Flock & facility breakdown:** estimated birds, estimated batches, layer birds, broiler birds, turkey birds, total houses, permanent houses, temporary houses, occupied houses, and empty houses.
- **Financial summary:** profit today.

Do not remove secondary information to achieve a shorter first screen. Do not change backend calculations or persist renderer-derived values. The dashboard is a presentation layer over the existing authoritative data.

## Regression checks

The dashboard renderer test must verify:
- Exactly seven headline KPI cards.
- Ten flock/facility breakdown cards.
- One financial summary card.
- All 18 existing metrics remain visible in their intended group.
- Existing daily period values and navigation targets remain unchanged.
