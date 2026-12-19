package com.grantinofarms.poultry.domain;

import java.math.BigInteger;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class FeedCostCalculator {
    private FeedCostCalculator() {}

    public static FifoSnapshot calculate(List<FeedPurchaseLot> purchases,
                                         List<FeedUsageEvent> usages, LocalDate asOf) {
        return calculate(purchases, List.of(), usages, List.of(), asOf);
    }

    public static FifoSnapshot calculate(List<FeedPurchaseLot> purchases,
                                         List<FeedOpeningStockLot> openingBalances,
                                         List<FeedUsageEvent> usages, LocalDate asOf) {
        return calculate(purchases, openingBalances, usages, List.of(), asOf);
    }

    public static FifoSnapshot calculate(List<FeedPurchaseLot> purchases,
                                         List<FeedOpeningStockLot> openingBalances,
                                         List<FeedUsageEvent> usages,
                                         List<FeedSaleEvent> sales, LocalDate asOf) {
        if (asOf == null) throw new IllegalArgumentException("asOf date is required.");

        List<LotState> states = new ArrayList<>();
        for (FeedPurchaseLot lot : purchases) {
            if (!lot.purchaseDate().isAfter(asOf)) {
                if (lot.quantityMilli() <= 0 || lot.totalCostMinor() < 0) {
                    throw new IllegalArgumentException("Feed purchase quantity and cost are invalid.");
                }
                states.add(new LotState(lot.id(), "PURCHASE", lot.purchaseDate(), lot.createdAt(),
                        lot.quantityMilli(), lot.totalCostMinor()));
            }
        }
        for (FeedOpeningStockLot opening : openingBalances) {
            if (!opening.effectiveDate().isAfter(asOf)) {
                if (opening.quantityMilli() <= 0) {
                    throw new IllegalArgumentException("Opening feed quantity must be positive.");
                }
                states.add(new LotState(opening.id(), "OPENING", opening.effectiveDate(), opening.createdAt(),
                        opening.quantityMilli(), null));
            }
        }
        states.sort(Comparator.comparing((LotState lot) -> lot.date)
                .thenComparing(lot -> lot.createdAt).thenComparing(lot -> lot.id));

        List<Movement> movements = new ArrayList<>();
        for (FeedUsageEvent usage : usages) {
            if (!usage.usageDate().isAfter(asOf)) {
                movements.add(new Movement(usage.usageDate(), usage.createdAt(), usage.id(), usage, null));
            }
        }
        for (FeedSaleEvent sale : sales) {
            if (!sale.saleDate().isAfter(asOf)) {
                movements.add(new Movement(sale.saleDate(), sale.createdAt(), sale.id(), null, sale));
            }
        }
        movements.sort(Comparator.comparing(Movement::date)
                .thenComparing(Movement::createdAt).thenComparing(Movement::id));

        Map<String, Long> usageCosts = new LinkedHashMap<>();
        Map<String, Long> usageKnownCosts = new LinkedHashMap<>();
        Map<String, Long> usageUnpricedQuantities = new LinkedHashMap<>();
        Map<String, Long> saleCosts = new LinkedHashMap<>();
        Map<String, Long> saleKnownCosts = new LinkedHashMap<>();
        Map<String, Long> saleUnpricedQuantities = new LinkedHashMap<>();
        Map<String, List<SaleAllocation>> saleAllocations = new LinkedHashMap<>();
        long consumedQuantity = 0L;
        long knownConsumedCost = 0L;
        long soldQuantity = 0L;
        long knownSoldCost = 0L;
        boolean consumedCostUnknown = false;
        boolean soldCostUnknown = false;

        for (Movement movement : movements) {
            boolean sale = movement.sale() != null;
            long quantity = sale ? movement.sale().quantityMilli() : movement.usage().quantityMilli();
            if (quantity <= 0) throw new IllegalArgumentException("Feed movement quantity must be positive.");

            long remaining = quantity;
            long knownCost = 0L;
            long unpricedQuantity = 0L;
            boolean costUnknown = false;
            List<SaleAllocation> allocations = new ArrayList<>();

            for (LotState lot : states) {
                if (remaining == 0 || lot.quantityRemaining <= 0 || !lot.availableAt(movement.date(), movement.createdAt())) continue;
                long take = Math.min(remaining, lot.quantityRemaining);
                Long allocatedCost = null;
                if (lot.costRemaining == null) {
                    costUnknown = true;
                    unpricedQuantity = Math.addExact(unpricedQuantity, take);
                } else {
                    allocatedCost = allocateLotCost(lot.costRemaining, lot.quantityRemaining, take);
                    lot.costRemaining = Math.subtractExact(lot.costRemaining, allocatedCost);
                    knownCost = Math.addExact(knownCost, allocatedCost);
                }
                if (sale) allocations.add(new SaleAllocation(lot.id, lot.type, take, allocatedCost));
                lot.quantityRemaining = Math.subtractExact(lot.quantityRemaining, take);
                remaining = Math.subtractExact(remaining, take);
            }
            if (remaining > 0) {
                throw new IllegalArgumentException(sale ? "Insufficient feed inventory for FIFO sale." : "Insufficient feed inventory for FIFO consumption.");
            }

            if (sale) {
                FeedSaleEvent event = movement.sale();
                soldQuantity = Math.addExact(soldQuantity, quantity);
                knownSoldCost = Math.addExact(knownSoldCost, knownCost);
                saleKnownCosts.put(event.id(), knownCost);
                saleUnpricedQuantities.put(event.id(), unpricedQuantity);
                saleCosts.put(event.id(), costUnknown ? null : knownCost);
                saleAllocations.put(event.id(), List.copyOf(allocations));
                if (costUnknown) soldCostUnknown = true;
            } else {
                FeedUsageEvent event = movement.usage();
                consumedQuantity = Math.addExact(consumedQuantity, quantity);
                knownConsumedCost = Math.addExact(knownConsumedCost, knownCost);
                usageKnownCosts.put(event.id(), knownCost);
                usageUnpricedQuantities.put(event.id(), unpricedQuantity);
                usageCosts.put(event.id(), costUnknown ? null : knownCost);
                if (costUnknown) consumedCostUnknown = true;
            }
        }

        long remainingQuantity = 0L;
        long knownRemainingCost = 0L;
        boolean remainingCostUnknown = false;
        for (LotState lot : states) {
            remainingQuantity = Math.addExact(remainingQuantity, lot.quantityRemaining);
            if (lot.quantityRemaining > 0) {
                if (lot.costRemaining == null) remainingCostUnknown = true;
                else knownRemainingCost = Math.addExact(knownRemainingCost, lot.costRemaining);
            }
        }

        return new FifoSnapshot(consumedQuantity, consumedCostUnknown ? null : knownConsumedCost,
                remainingQuantity, remainingCostUnknown ? null : knownRemainingCost,
                knownConsumedCost, knownRemainingCost,
                java.util.Collections.unmodifiableMap(usageCosts),
                java.util.Collections.unmodifiableMap(usageKnownCosts),
                java.util.Collections.unmodifiableMap(usageUnpricedQuantities),
                soldQuantity, soldCostUnknown ? null : knownSoldCost, knownSoldCost,
                java.util.Collections.unmodifiableMap(saleCosts),
                java.util.Collections.unmodifiableMap(saleKnownCosts),
                java.util.Collections.unmodifiableMap(saleUnpricedQuantities),
                java.util.Collections.unmodifiableMap(saleAllocations));
    }

    public static long costForUsage(List<FeedPurchaseLot> purchases,
                                    List<FeedUsageEvent> existingUsages,
                                    FeedUsageEvent proposedUsage) {
        Long cost = costBreakdownForUsage(purchases, List.of(), existingUsages, List.of(), proposedUsage).totalCostMinor();
        if (cost == null) throw new IllegalStateException("Opening stock costing requires the opening-balance FIFO overload.");
        return cost;
    }

    public static Long costForUsage(List<FeedPurchaseLot> purchases,
                                    List<FeedOpeningStockLot> openingBalances,
                                    List<FeedUsageEvent> existingUsages,
                                    FeedUsageEvent proposedUsage) {
        return costBreakdownForUsage(purchases, openingBalances, existingUsages, List.of(), proposedUsage).totalCostMinor();
    }

    public static UsageCost costBreakdownForUsage(List<FeedPurchaseLot> purchases,
                                                   List<FeedOpeningStockLot> openingBalances,
                                                   List<FeedUsageEvent> existingUsages,
                                                   FeedUsageEvent proposedUsage) {
        return costBreakdownForUsage(purchases, openingBalances, existingUsages, List.of(), proposedUsage);
    }

    public static UsageCost costBreakdownForUsage(List<FeedPurchaseLot> purchases,
                                                   List<FeedOpeningStockLot> openingBalances,
                                                   List<FeedUsageEvent> existingUsages,
                                                   List<FeedSaleEvent> existingSales,
                                                   FeedUsageEvent proposedUsage) {
        if (proposedUsage == null) throw new IllegalArgumentException("Proposed feed usage is required.");
        List<FeedUsageEvent> withProposed = new ArrayList<>(existingUsages);
        withProposed.add(proposedUsage);
        FifoSnapshot after = calculate(purchases, openingBalances, withProposed, existingSales, proposedUsage.usageDate());
        if (!after.usageCostsMinor().containsKey(proposedUsage.id())) {
            throw new IllegalStateException("Proposed feed usage was not included in FIFO calculation.");
        }
        return new UsageCost(after.usageCostsMinor().get(proposedUsage.id()),
                after.usageKnownCostsMinor().getOrDefault(proposedUsage.id(), 0L));
    }

    public static SaleCost costBreakdownForSale(List<FeedPurchaseLot> purchases,
                                                List<FeedOpeningStockLot> openingBalances,
                                                List<FeedUsageEvent> usages,
                                                List<FeedSaleEvent> existingSales,
                                                FeedSaleEvent proposedSale) {
        if (proposedSale == null) throw new IllegalArgumentException("Proposed feed sale is required.");
        List<FeedSaleEvent> withProposed = new ArrayList<>(existingSales);
        withProposed.add(proposedSale);
        FifoSnapshot after = calculate(purchases, openingBalances, usages, withProposed, proposedSale.saleDate());
        if (!after.saleCostsMinor().containsKey(proposedSale.id())) {
            throw new IllegalStateException("Proposed feed sale was not included in FIFO calculation.");
        }
        return new SaleCost(after.saleCostsMinor().get(proposedSale.id()),
                after.saleKnownCostsMinor().getOrDefault(proposedSale.id(), 0L),
                after.saleUnpricedQuantitiesMilli().getOrDefault(proposedSale.id(), 0L),
                after.saleAllocations().getOrDefault(proposedSale.id(), List.of()));
    }

    public record UsageCost(Long totalCostMinor, long knownCostMinor) {}
    public record SaleCost(Long totalCostMinor, long knownCostMinor, long unpricedQuantityMilli,
                           List<SaleAllocation> allocations) {}
    public record SaleAllocation(String lotId, String lotType, long quantityMilli, Long costMinor) {}

    private static long allocateLotCost(long costRemaining, long quantityRemaining, long quantityTaken) {
        if (quantityTaken == quantityRemaining) return costRemaining;
        return BigInteger.valueOf(costRemaining).multiply(BigInteger.valueOf(quantityTaken))
                .divide(BigInteger.valueOf(quantityRemaining)).longValueExact();
    }

    private record Movement(LocalDate date, java.time.Instant createdAt, String id,
                            FeedUsageEvent usage, FeedSaleEvent sale) {}

    private static final class LotState {
        private final String id;
        private final String type;
        private final LocalDate date;
        private final java.time.Instant createdAt;
        private long quantityRemaining;
        private Long costRemaining;

        private LotState(String id, String type, LocalDate date, java.time.Instant createdAt,
                         long quantity, Long cost) {
            this.id = id; this.type = type; this.date = date; this.createdAt = createdAt;
            this.quantityRemaining = quantity; this.costRemaining = cost;
        }

        private boolean availableAt(LocalDate movementDate, java.time.Instant movementCreatedAt) {
            if (date.isBefore(movementDate)) return true;
            if (date.isAfter(movementDate)) return false;
            return !createdAt.isAfter(movementCreatedAt);
        }
    }

    public record FifoSnapshot(
            long consumedQuantityMilli, Long consumedCostMinor,
            long remainingQuantityMilli, Long remainingCostMinor,
            long knownConsumedCostMinor, long knownRemainingCostMinor,
            Map<String, Long> usageCostsMinor, Map<String, Long> usageKnownCostsMinor,
            Map<String, Long> usageUnpricedQuantitiesMilli,
            long soldQuantityMilli, Long soldCostMinor, long knownSoldCostMinor,
            Map<String, Long> saleCostsMinor, Map<String, Long> saleKnownCostsMinor,
            Map<String, Long> saleUnpricedQuantitiesMilli,
            Map<String, List<SaleAllocation>> saleAllocations
    ) {}
}
