package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.dto.BatchFeedCostResponse;
import com.grantinofarms.poultry.exception.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Shared financial aggregation for dashboards and reports.
 *
 * Bird purchases are sourced from batches.original_purchase_cost_minor (not also
 * bird_purchases). Farm profit includes the single posted FEED purchase expense;
 * batch profit attributes FIFO feed consumption cost to the consuming batch.
 * Inventory purchase expenses remain farm-level ledger entries. Batch expense
 * rows that duplicate an already-expensed inventory purchase are excluded from
 * totals; the source rows are never modified.
 */
@Service
public class FinancialCalculationService {
    private static final double INVENTORY_NAME_MATCH_THRESHOLD = 0.82;

    private final JdbcTemplate jdbc;
    private final FeedService feed;
    private final BirdCostService birdCosts;

    public FinancialCalculationService(JdbcTemplate jdbc, FeedService feed, BirdCostService birdCosts) {
        this.jdbc = jdbc;
        this.feed = feed;
        this.birdCosts = birdCosts;
    }

    public FinancialSummary farmToDate(String farmId, LocalDate asOf) {
        List<BatchRow> batches = jdbc.query("""
                SELECT id, placement_date, original_purchase_cost_minor
                FROM batches
                WHERE farm_id = ? AND status <> 'CANCELLED' AND placement_date <= ?
                ORDER BY placement_date, id
                """, (rs, n) -> new BatchRow(
                rs.getString("id"),
                LocalDate.parse(rs.getString("placement_date")),
                nullableLong(rs, "original_purchase_cost_minor")
        ), farmId, asOf.toString());

        long known = expenseLedgerTotal(farmId, null, null, asOf);
        long expenseCount = expenseLedgerCount(farmId, null, null, asOf);
        boolean complete = true;

        for (BatchRow batch : batches) {
            if (batch.initialCostMinor() == null) {
                complete = false;
            } else {
                known = Math.addExact(known, batch.initialCostMinor());
            }

            // Feed purchases already create one farm-level FEED expense. Feed
            // consumption is attributed to batches, but must not be charged a
            // second time in the farm-wide purchase-expense total.
            known = Math.addExact(known, additionalCosts(batch.id(), null, asOf));
        }

        if (hasUnknownFeedSaleCost(farmId, null, asOf)) complete = false;
        return summary(known, complete, expenseCount);
    }

    public FinancialSummary batchToDate(String batchId, LocalDate asOf) {
        BatchRow batch = requireBatch(batchId);
        boolean complete = batch.initialCostMinor() != null;
        long known = batch.initialCostMinor() == null ? 0L : batch.initialCostMinor();

        known = Math.addExact(known, expenseLedgerTotal(batch.farmId(), batchId, null, asOf));
        long count = expenseLedgerCount(batch.farmId(), batchId, null, asOf);
        known = Math.addExact(known, additionalCosts(batchId, null, asOf));

        var birdCost = birdCosts.get(batchId, asOf);
        known = Math.addExact(known, birdCost.transferInCostMinor());
        if (birdCost.transferOutCostMinor() == null) {
            complete = false;
        } else {
            known = Math.subtractExact(known, birdCost.transferOutCostMinor());
        }

        BatchFeedCostResponse feedCost = feed.batchCost(batchId, asOf);
        known = Math.addExact(known, feedCost.knownFeedCostMinor());
        if (feedCost.feedCostMinor() == null) complete = false;

        return summary(known, complete, count);
    }

    public FinancialSummary period(String farmId, String batchId, LocalDate from, LocalDate to) {
        List<BatchRow> batches = batchId == null
                ? jdbc.query("""
                    SELECT id, placement_date, original_purchase_cost_minor
                    FROM batches
                    WHERE farm_id = ? AND status <> 'CANCELLED'
                      AND placement_date BETWEEN ? AND ?
                    ORDER BY placement_date, id
                    """, (rs, n) -> new BatchRow(rs.getString("id"),
                        LocalDate.parse(rs.getString("placement_date")),
                        nullableLong(rs, "original_purchase_cost_minor")),
                    farmId, from.toString(), to.toString())
                : jdbc.query("""
                    SELECT id, placement_date, original_purchase_cost_minor
                    FROM batches
                    WHERE farm_id = ? AND id = ? AND status <> 'CANCELLED'
                      AND placement_date BETWEEN ? AND ?
                    """, (rs, n) -> new BatchRow(rs.getString("id"),
                        LocalDate.parse(rs.getString("placement_date")),
                        nullableLong(rs, "original_purchase_cost_minor")),
                    farmId, batchId, from.toString(), to.toString());

        long known = expenseLedgerTotal(farmId, batchId, from, to);
        long count = expenseLedgerCount(farmId, batchId, from, to);
        boolean complete = true;

        for (BatchRow batch : batches) {
            if (batch.initialCostMinor() == null) complete = false;
            else known = Math.addExact(known, batch.initialCostMinor());
        }

        known = Math.addExact(known, additionalCosts(batchId, from, to));

        if (batchId != null) {
            BatchFeedCostResponse feedPeriod = feed.batchCost(batchId, from, to);
            known = Math.addExact(known, feedPeriod.knownFeedCostMinor());
            if (feedPeriod.feedCostMinor() == null) complete = false;

            BatchRow selected = requireBatch(batchId);
            long transferIn = scalar("""
                    SELECT COALESCE(SUM(amount_minor), 0)
                    FROM bird_cost_events
                    WHERE batch_id = ? AND event_type = 'TRANSFER_IN_COST'
                      AND event_date BETWEEN ? AND ?
                    """, batchId, from.toString(), to.toString());
            known = Math.addExact(known, transferIn);

            long transferOutCount = scalar("""
                    SELECT COUNT(*)
                    FROM bird_population_events
                    WHERE batch_id = ? AND event_type = 'TRANSFER_OUT'
                      AND event_date BETWEEN ? AND ?
                    """, batchId, from.toString(), to.toString());
            if (transferOutCount > 0) {
                Long transferOutTo = birdCosts.get(batchId, to).transferOutCostMinor();
                Long transferOutBefore = from.isAfter(selected.placementDate())
                        ? birdCosts.get(batchId, from.minusDays(1)).transferOutCostMinor()
                        : 0L;
                if (transferOutTo == null || transferOutBefore == null) {
                    complete = false;
                } else {
                    known = Math.subtractExact(known, Math.subtractExact(transferOutTo, transferOutBefore));
                }
            }
        }

        if (batchId == null && hasUnknownFeedSaleCost(farmId, from, to)) complete = false;
        return summary(known, complete, count);
    }

    private boolean hasUnknownFeedSaleCost(String farmId, LocalDate from, LocalDate to) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM feed_sales s
                WHERE s.farm_id=? AND s.cost_minor IS NULL
                  AND (? IS NULL OR s.sale_date>=?) AND s.sale_date<=?
                  AND NOT EXISTS (SELECT 1 FROM transaction_reversals r
                    WHERE r.original_type='FEED_SALE' AND r.original_id=s.id)
                """, Integer.class, farmId, from == null ? null : from.toString(),
                from == null ? null : from.toString(), to.toString());
        return count != null && count > 0;
    }

    private long additionalCosts(String batchId, LocalDate from, LocalDate to) {
        String sql = """
                SELECT COALESCE(SUM(e.amount_minor), 0)
                FROM bird_cost_events e
                JOIN batches b ON b.id = e.batch_id
                WHERE b.status <> 'CANCELLED'
                  AND e.event_type = 'ADDITIONAL_COST'
                  AND (e.reason IS NULL OR e.reason NOT LIKE 'Feed usage:%')
                  AND (? IS NULL OR e.batch_id = ?)
                  AND (? IS NULL OR e.event_date >= ?)
                  AND e.event_date <= ?
                """;
        return scalar(sql, batchId, batchId,
                from == null ? null : from.toString(), from == null ? null : from.toString(),
                to.toString());
    }

    private long expenseLedgerTotal(String farmId, String batchId, LocalDate from, LocalDate to) {
        List<ExpenseRow> rows = expenseRows(farmId, batchId, from, to);
        List<InventoryPurchase> purchases = inventoryPurchases(farmId, from, to);
        long total = 0L;
        for (ExpenseRow row : rows) {
            if (isDuplicateInventoryPurchase(row, rows, purchases)) continue;
            total = Math.addExact(total, row.amountMinor());
        }
        return total;
    }

    private long expenseLedgerCount(String farmId, String batchId, LocalDate from, LocalDate to) {
        List<ExpenseRow> rows = expenseRows(farmId, batchId, from, to);
        List<InventoryPurchase> purchases = inventoryPurchases(farmId, from, to);
        return rows.stream()
                .filter(row -> !isDuplicateInventoryPurchase(row, rows, purchases))
                .count();
    }

    public List<String> duplicateInventoryExpenseIds(String farmId, LocalDate from, LocalDate to) {
        List<ExpenseRow> rows = expenseRows(farmId, null, from, to);
        List<InventoryPurchase> purchases = inventoryPurchases(farmId, from, to);
        return rows.stream()
                .filter(row -> isDuplicateInventoryPurchase(row, rows, purchases))
                .map(ExpenseRow::id)
                .toList();
    }

    private List<ExpenseRow> expenseRows(String farmId, String batchId, LocalDate from, LocalDate to) {
        StringBuilder sql = new StringBuilder("""
                SELECT id, batch_id, occurred_date, amount_minor, reference_type, description
                FROM expenses
                WHERE farm_id = ?
                """);
        List<Object> args = new ArrayList<>();
        args.add(farmId);
        if (batchId != null) {
            sql.append(" AND batch_id = ?");
            args.add(batchId);
        }
        if (from != null) {
            sql.append(" AND occurred_date >= ?");
            args.add(from.toString());
        }
        sql.append(" AND occurred_date <= ?");
        args.add(to.toString());
        sql.append(" ORDER BY occurred_date, id");
        return jdbc.query(sql.toString(), (rs, n) -> new ExpenseRow(
                rs.getString("id"), rs.getString("batch_id"),
                LocalDate.parse(rs.getString("occurred_date")), rs.getLong("amount_minor"),
                rs.getString("reference_type"), rs.getString("description")
        ), args.toArray());
    }

    /**
     * Only match an unreferenced batch expense when a corresponding farm-level
     * inventory purchase expense already exists and the date, amount and item
     * description identify exactly one purchase and exactly one batch expense.
     */
    private boolean isDuplicateInventoryPurchase(
            ExpenseRow row, List<ExpenseRow> allRows, List<InventoryPurchase> purchases
    ) {
        if (row.batchId() == null || row.referenceType() != null || row.description() == null) return false;

        List<InventoryPurchase> candidates = purchases.stream()
                .filter(purchase -> purchase.date().equals(row.date()))
                .filter(purchase -> purchase.amountMinor() == row.amountMinor())
                .filter(purchase -> nameSimilarity(row.description(), purchase.itemName())
                        >= INVENTORY_NAME_MATCH_THRESHOLD)
                .toList();
        if (candidates.size() != 1) return false;

        InventoryPurchase match = candidates.get(0);
        long matchingBatchExpenses = allRows.stream()
                .filter(candidate -> candidate.batchId() != null && candidate.referenceType() == null)
                .filter(candidate -> candidate.date().equals(match.date()))
                .filter(candidate -> candidate.amountMinor() == match.amountMinor())
                .filter(candidate -> candidate.description() != null
                        && nameSimilarity(candidate.description(), match.itemName())
                        >= INVENTORY_NAME_MATCH_THRESHOLD)
                .count();
        return matchingBatchExpenses == 1;
    }

    private List<InventoryPurchase> inventoryPurchases(String farmId, LocalDate from, LocalDate to) {
        String sql = """
                SELECT m.id, m.movement_date, m.total_cost_minor, i.name
                FROM inventory_movements m
                JOIN inventory_items i ON i.id = m.inventory_item_id AND i.farm_id = m.farm_id
                JOIN expenses posted ON posted.farm_id = m.farm_id
                    AND posted.reference_type = 'INVENTORY_PURCHASE'
                    AND posted.reference_id = m.id
                    AND posted.occurred_date = m.movement_date
                    AND posted.amount_minor = m.total_cost_minor
                WHERE m.farm_id = ? AND m.movement_type = 'RECEIVE'
                  AND m.source = 'PURCHASE' AND m.total_cost_minor IS NOT NULL
                """ + (from == null ? "" : " AND m.movement_date >= ? ")
                + " AND m.movement_date <= ? ORDER BY m.movement_date, m.id";
        List<Object> args = new ArrayList<>();
        args.add(farmId);
        if (from != null) args.add(from.toString());
        args.add(to.toString());
        return jdbc.query(sql, (rs, n) -> new InventoryPurchase(
                rs.getString("id"), LocalDate.parse(rs.getString("movement_date")),
                rs.getLong("total_cost_minor"), rs.getString("name")
        ), args.toArray());
    }

    private double nameSimilarity(String description, String itemName) {
        String left = normalizeItemName(description).replaceFirst("^\\d+x?", "");
        String right = normalizeItemName(itemName);
        if (left.isEmpty() || right.isEmpty()) return 0.0;
        int distance = levenshtein(left, right);
        return 1.0 - (double) distance / Math.max(left.length(), right.length());
    }

    private String normalizeItemName(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private int levenshtein(String left, String right) {
        int[] previous = new int[right.length() + 1];
        int[] current = new int[right.length() + 1];
        for (int j = 0; j <= right.length(); j++) previous[j] = j;
        for (int i = 1; i <= left.length(); i++) {
            current[0] = i;
            for (int j = 1; j <= right.length(); j++) {
                int cost = left.charAt(i - 1) == right.charAt(j - 1) ? 0 : 1;
                current[j] = Math.min(
                        Math.min(current[j - 1] + 1, previous[j] + 1),
                        previous[j - 1] + cost
                );
            }
            System.arraycopy(current, 0, previous, 0, current.length);
        }
        return previous[right.length()];
    }

    private BatchRow requireBatch(String batchId) {
        List<BatchRow> rows = jdbc.query("""
                SELECT id, farm_id, placement_date, original_purchase_cost_minor
                FROM batches WHERE id = ?
                """, (rs, n) -> new BatchRow(
                rs.getString("id"), LocalDate.parse(rs.getString("placement_date")),
                nullableLong(rs, "original_purchase_cost_minor"), rs.getString("farm_id")
        ), batchId);
        if (rows.isEmpty()) {
            throw new ApiException(org.springframework.http.HttpStatus.NOT_FOUND,
                    "BATCH_NOT_FOUND", "Batch not found.");
        }
        return rows.get(0);
    }

    private Long nullableLong(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        Number value = (Number) rs.getObject(column);
        return value == null ? null : value.longValue();
    }

    private long scalar(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0L : value;
    }

    public FinancialPosition position(FinancialSummary costs, Long revenueMinor) {
        boolean revenueComplete = revenueMinor != null;
        Long profit = costs.complete() && revenueComplete
                ? Math.subtractExact(revenueMinor, costs.expensesMinor()) : null;
        Long minimumLoss = !costs.complete() && revenueComplete
                && costs.knownExpensesMinor() > revenueMinor
                ? Math.subtractExact(costs.knownExpensesMinor(), revenueMinor) : null;
        return new FinancialPosition(profit, minimumLoss, revenueComplete);
    }

    private FinancialSummary summary(long known, boolean complete, long count) {
        return new FinancialSummary(complete ? known : null, known, complete, count);
    }

    private record BatchRow(String id, LocalDate placementDate, Long initialCostMinor, String farmId) {
        private BatchRow(String id, LocalDate placementDate, Long initialCostMinor) {
            this(id, placementDate, initialCostMinor, null);
        }
    }

    private record ExpenseRow(String id, String batchId, LocalDate date, long amountMinor,
                              String referenceType, String description) {}

    private record InventoryPurchase(String id, LocalDate date, long amountMinor, String itemName) {}

    public record FinancialSummary(Long expensesMinor, long knownExpensesMinor,
                                   boolean complete, long expenseCount) {}

    public record FinancialPosition(Long profitMinor, Long minimumLossMinor, boolean revenueComplete) {}
}
