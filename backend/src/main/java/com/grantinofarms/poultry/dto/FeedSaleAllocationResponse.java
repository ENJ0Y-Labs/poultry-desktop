package com.grantinofarms.poultry.dto;

public record FeedSaleAllocationResponse(
        String lotType,
        String lotId,
        long quantityMilli,
        Long costMinor
) {}
