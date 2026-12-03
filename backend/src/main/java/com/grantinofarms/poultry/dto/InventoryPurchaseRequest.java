package com.grantinofarms.poultry.dto;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.LocalDate;
public record InventoryPurchaseRequest(@NotNull LocalDate purchaseDate, @NotNull @Positive BigDecimal quantity,
        @Positive long totalCostMinor, String supplierId, String batchId, String notes) {}
