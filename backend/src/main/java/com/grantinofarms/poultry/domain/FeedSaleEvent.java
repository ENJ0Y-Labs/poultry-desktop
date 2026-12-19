package com.grantinofarms.poultry.domain;

import java.time.Instant;
import java.time.LocalDate;

public record FeedSaleEvent(
        String id,
        String feedTypeId,
        LocalDate saleDate,
        long quantityMilli,
        Instant createdAt
) {}
