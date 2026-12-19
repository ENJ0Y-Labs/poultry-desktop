package com.grantinofarms.poultry.dto;

import java.time.LocalDate;
import java.util.List;

public record FeedSaleResponse(
        String id,
        String feedTypeId,
        String feedTypeName,
        String brand,
        String customerId,
        String customerName,
        LocalDate saleDate,
        long quantityMilli,
        String unit,
        long unitPriceMinor,
        long totalAmountMinor,
        Long costMinor,
        long knownCostMinor,
        long unpricedQuantityMilli,
        boolean reversed,
        String createdAt,
        List<FeedSaleAllocationResponse> allocations
) {
    public FeedSaleResponse {
        allocations = allocations == null ? List.of() : List.copyOf(allocations);
    }
}
