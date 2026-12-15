package com.grantinofarms.poultry.dto;

import java.time.LocalDate;

public record BatchFeedCostResponse(
        String batchId,
        LocalDate asOf,
        int currentBirds,
        long consumedQuantityMilli,
        Long feedCostMinor,
        Long feedCostPerBirdMinor,
        long knownFeedCostMinor,
        long unpricedFeedQuantityMilli
) {
    public BatchFeedCostResponse(String batchId, LocalDate asOf, int currentBirds,
                                 long consumedQuantityMilli, Long feedCostMinor,
                                 Long feedCostPerBirdMinor) {
        this(batchId, asOf, currentBirds, consumedQuantityMilli, feedCostMinor,
                feedCostPerBirdMinor, feedCostMinor == null ? 0L : feedCostMinor, 0L);
    }

    public BatchFeedCostResponse(String batchId, LocalDate asOf, int currentBirds,
                                 long consumedQuantityMilli, Long feedCostMinor,
                                 Long feedCostPerBirdMinor, long knownFeedCostMinor) {
        this(batchId, asOf, currentBirds, consumedQuantityMilli, feedCostMinor,
                feedCostPerBirdMinor, knownFeedCostMinor, 0L);
    }
}
