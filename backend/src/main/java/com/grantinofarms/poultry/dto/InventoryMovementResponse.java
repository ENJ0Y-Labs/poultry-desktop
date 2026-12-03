package com.grantinofarms.poultry.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record InventoryMovementResponse(
        String id,
        String inventoryItemId,
        String itemName,
        String category,
        LocalDate movementDate,
        String movementType,
        BigDecimal quantity,
        String reason,
        String source,
        String batchId, String createdAt, String supplierId, Long totalCostMinor
) {
    public InventoryMovementResponse(String id, String inventoryItemId, String itemName, String category,
            LocalDate movementDate, String movementType, BigDecimal quantity, String reason, String source,
            String batchId, String createdAt) {
        this(id, inventoryItemId, itemName, category, movementDate, movementType, quantity,
                reason, source, batchId, createdAt, null, null);
    }
}
