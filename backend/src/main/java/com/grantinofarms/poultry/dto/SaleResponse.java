package com.grantinofarms.poultry.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SaleResponse(
        String id,
        String farmId,
        String batchId,
        String customerId,
        String customerName,
        String customerPhone,
        LocalDate saleDate,
        String saleType,
        BigDecimal quantity,
        String unit,
        long unitPriceMinor,
        long totalAmountMinor,
        String referenceType,
        String referenceId,
        Long costMinor,
        long knownCostMinor,
        boolean reversed
) {
    public SaleResponse(String id, String farmId, String batchId, String customerId,
                        String customerName, String customerPhone, LocalDate saleDate,
                        String saleType, BigDecimal quantity, String unit, long unitPriceMinor,
                        long totalAmountMinor, String referenceType, String referenceId) {
        this(id, farmId, batchId, customerId, customerName, customerPhone, saleDate,
                saleType, quantity, unit, unitPriceMinor, totalAmountMinor,
                referenceType, referenceId, null, 0L, false);
    }
}
