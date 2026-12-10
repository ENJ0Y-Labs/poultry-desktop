package com.grantinofarms.poultry.dto;

import java.time.LocalDate;

public record FeedUsageHistoryResponse(
        String id,
        String batchId,
        String batchCode,
        String feedTypeId,
        String feedTypeName,
        String brand,
        LocalDate usageDate,
        long quantityMilli,
        String unit,
        String reason,
        String createdAt
) {}
