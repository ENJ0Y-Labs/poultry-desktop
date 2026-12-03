package com.grantinofarms.poultry.dto;

import java.time.LocalDate;

public record FeedPurchaseHistoryResponse(
        String id,
        String feedTypeId,
        String feedTypeName,
        String brand,
        String supplierName,
        LocalDate purchaseDate,
        long quantityMilli,
        String unit,
        long totalCostMinor,
        String createdAt
) {}
