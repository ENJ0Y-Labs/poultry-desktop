package com.grantinofarms.poultry.dto;

import java.util.List;

/** Farm-wide feed usage totals for an inclusive reporting period. */
public record FarmFeedUsageSummary(
        long consumedQuantityMilli,
        Long feedCostMinor,
        long knownFeedCostMinor,
        List<String> units
) {
    public FarmFeedUsageSummary {
        units = units == null ? List.of() : List.copyOf(units);
    }
}
