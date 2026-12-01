package com.grantinofarms.poultry.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

import java.time.LocalDate;

public record DrugRecordRequest(
        @NotNull LocalDate recordDate,
        @NotBlank String drug,
        @NotNull @Positive Integer quantity,
        @PositiveOrZero long costMinor,
        @NotBlank String reason
) {}
