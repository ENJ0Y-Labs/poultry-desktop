package com.grantinofarms.poultry.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;

public record FeedSaleRequest(
        @NotBlank String feedTypeId,
        @NotNull LocalDate saleDate,
        @NotNull @DecimalMin("0.001") @Digits(integer = 12, fraction = 3) BigDecimal quantity,
        @NotBlank String customerName,
        @Positive long unitPriceMinor
) {}
