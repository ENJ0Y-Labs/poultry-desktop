package com.grantinofarms.poultry.repository;

import com.grantinofarms.poultry.domain.FeedPurchaseLot;
import com.grantinofarms.poultry.domain.FeedOpeningStockLot;
import com.grantinofarms.poultry.domain.FeedUsageEvent;
import com.grantinofarms.poultry.domain.FeedSaleEvent;
import com.grantinofarms.poultry.dto.FeedSaleResponse;
import com.grantinofarms.poultry.dto.FeedSaleAllocationResponse;
import com.grantinofarms.poultry.dto.FeedTypeResponse;
import com.grantinofarms.poultry.dto.FeedPurchaseHistoryResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Repository
public class FeedRepository {
    private final JdbcTemplate jdbc;

    public FeedRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<FeedTypeResponse> findTypes(String farmId) {
        List<FeedTypeResponse> rows = jdbc.query("""
                SELECT id, name, unit, applicable_type, status, kg_per_unit, brand, packaging_name, package_weight_kg
                FROM feed_types WHERE farm_id = ? ORDER BY name, COALESCE(brand, '')
                """,
                (rs, n) -> new FeedTypeResponse(
                        rs.getString("id"), rs.getString("name"), rs.getString("unit"),
                        rs.getString("applicable_type"), rs.getString("status"), rs.getBigDecimal("kg_per_unit"),
                        rs.getString("brand"), rs.getString("packaging_name"), rs.getBigDecimal("package_weight_kg")
                ), farmId);
        return rows.stream().map(this::withApplicability).toList();
    }

    public FeedTypeResponse findType(String id) {
        List<FeedTypeResponse> rows = jdbc.query("""
                SELECT id, name, unit, applicable_type, status, kg_per_unit, brand, packaging_name, package_weight_kg
                FROM feed_types WHERE id = ?
                """,
                (rs, n) -> new FeedTypeResponse(
                        rs.getString("id"), rs.getString("name"), rs.getString("unit"),
                        rs.getString("applicable_type"), rs.getString("status"), rs.getBigDecimal("kg_per_unit"),
                        rs.getString("brand"), rs.getString("packaging_name"), rs.getBigDecimal("package_weight_kg")
                ), id);
        return rows.isEmpty() ? null : withApplicability(rows.get(0));
    }

    private FeedTypeResponse withApplicability(FeedTypeResponse type) {
        return new FeedTypeResponse(type.id(), type.name(), type.unit(), type.applicableType(), type.status(),
                type.kgPerUnit(), type.brand(), type.packagingName(), type.packageWeightKg(),
                findApplicableTypes(type.id()));
    }

    public String typeFarmId(String id) {
        return jdbc.queryForObject("SELECT farm_id FROM feed_types WHERE id = ?", String.class, id);
    }

    public String typeUnit(String id) {
        return jdbc.queryForObject("SELECT unit FROM feed_types WHERE id = ?", String.class, id);
    }

    public String typeScope(String id) {
        return jdbc.queryForObject("SELECT applicable_type FROM feed_types WHERE id = ?", String.class, id);
    }

    public void insertType(String id, String farmId, String name, String unit, String legacyScope,
                           java.math.BigDecimal kgPerUnit, String brand, String packagingName,
                           java.math.BigDecimal packageWeightKg, List<String> applicableTypes, String now) {
        jdbc.update("""
                INSERT INTO feed_types
                    (id, farm_id, name, unit, applicable_type, status, kg_per_unit, brand, packaging_name, package_weight_kg, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?)
                """, id, farmId, name, unit, legacyScope, kgPerUnit, brand, packagingName, packageWeightKg, now, now);
        for (String birdType : applicableTypes) {
            jdbc.update("INSERT INTO feed_type_applicability (feed_type_id, bird_type) VALUES (?, ?)", id, birdType);
        }
    }

    public boolean productIdentityExists(String farmId, String name, String brand, String excludingId) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM feed_types
                WHERE farm_id = ?
                  AND lower(trim(name)) = lower(trim(?))
                  AND lower(trim(COALESCE(brand, ''))) = lower(trim(COALESCE(?, '')))
                  AND (? IS NULL OR id <> ?)
                """, Integer.class, farmId, name, brand, excludingId, excludingId);
        return count != null && count > 0;
    }

    public void updateProductIdentity(String id, String name, String brand, String packagingName,
                                      java.math.BigDecimal packageWeightKg, String now) {
        jdbc.update("""
                UPDATE feed_types
                SET name = ?, brand = ?, packaging_name = ?, package_weight_kg = ?, updated_at = ?
                WHERE id = ?
                """, name, brand, packagingName, packageWeightKg, now, id);
    }

    public List<String> findApplicableTypes(String feedTypeId) {
        return jdbc.query("SELECT bird_type FROM feed_type_applicability WHERE feed_type_id = ? ORDER BY CASE bird_type WHEN 'LAYER' THEN 1 WHEN 'BROILER' THEN 2 WHEN 'TURKEY' THEN 3 END",
                (rs, n) -> rs.getString("bird_type"), feedTypeId);
    }


    public void insertOpeningBalance(String id, String farmId, String feedTypeId, LocalDate date,
                                    long quantityMilli, String unit, String reason, String now) {
        jdbc.update("""
                INSERT INTO feed_opening_balances
                    (id, farm_id, feed_type_id, effective_date, quantity_milli, unit, reason, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, id, farmId, feedTypeId, date.toString(), quantityMilli, unit, reason, now);
    }

    public List<com.grantinofarms.poultry.dto.FeedOpeningBalanceResponse> findOpeningBalances(String feedTypeId) {
        return jdbc.query("""
                SELECT b.id, b.feed_type_id, t.name AS feed_type_name, t.brand, b.effective_date,
                       b.quantity_milli, b.unit, b.reason, b.created_at
                FROM feed_opening_balances b
                JOIN feed_types t ON t.id = b.feed_type_id
                WHERE b.feed_type_id = ?
                ORDER BY b.effective_date, b.created_at
                """, (rs, n) -> new com.grantinofarms.poultry.dto.FeedOpeningBalanceResponse(
                rs.getString("id"), rs.getString("feed_type_id"), rs.getString("feed_type_name"),
                LocalDate.parse(rs.getString("effective_date")), rs.getLong("quantity_milli"),
                rs.getString("unit"), rs.getString("reason"), rs.getString("created_at"), rs.getString("brand")
        ), feedTypeId);
    }

    public List<FeedOpeningStockLot> findOpeningLots(String feedTypeId, LocalDate asOf) {
        return jdbc.query("""
                SELECT id, feed_type_id, effective_date, quantity_milli, created_at
                FROM feed_opening_balances
                WHERE feed_type_id = ? AND effective_date <= ?
                ORDER BY effective_date ASC, created_at ASC
                """,
                (rs, n) -> new FeedOpeningStockLot(
                        rs.getString("id"), rs.getString("feed_type_id"),
                        LocalDate.parse(rs.getString("effective_date")),
                        rs.getLong("quantity_milli"), Instant.parse(rs.getString("created_at"))
                ), feedTypeId, asOf.toString());
    }

    public LocalDate latestOpeningBalanceDate(String feedTypeId) {
        List<String> dates = jdbc.query(
                "SELECT effective_date FROM feed_opening_balances WHERE feed_type_id = ? ORDER BY effective_date DESC, created_at DESC LIMIT 1",
                (rs, n) -> rs.getString("effective_date"), feedTypeId);
        return dates.isEmpty() ? null : LocalDate.parse(dates.get(0));
    }

    public void updateKgPerUnit(String id, java.math.BigDecimal kgPerUnit, String now) {
        jdbc.update("UPDATE feed_types SET kg_per_unit = ?, updated_at = ? WHERE id = ?", kgPerUnit, now, id);
    }

    public void archiveType(String id, String now) {
        jdbc.update("UPDATE feed_types SET status = 'ARCHIVED', updated_at = ? WHERE id = ?", now, id);
    }

    public List<FeedPurchaseHistoryResponse> findPurchaseHistory(String farmId) {
        return jdbc.query("""
                SELECT p.id, p.feed_type_id, t.name AS feed_type_name, t.brand,
                       s.name AS supplier_name, p.purchase_date, p.quantity_milli,
                       p.unit, p.total_cost_minor, p.created_at
                FROM feed_purchases p
                JOIN feed_types t ON t.id = p.feed_type_id AND t.farm_id = p.farm_id
                LEFT JOIN suppliers s ON s.id = p.supplier_id AND s.farm_id = p.farm_id
                WHERE p.farm_id = ?
                ORDER BY p.purchase_date DESC, p.created_at DESC, p.id DESC
                """,
                (rs, n) -> new FeedPurchaseHistoryResponse(
                        rs.getString("id"),
                        rs.getString("feed_type_id"),
                        rs.getString("feed_type_name"),
                        rs.getString("brand"),
                        rs.getString("supplier_name"),
                        LocalDate.parse(rs.getString("purchase_date")),
                        rs.getLong("quantity_milli"),
                        rs.getString("unit"),
                        rs.getLong("total_cost_minor"),
                        rs.getString("created_at")
                ), farmId);
    }

    public List<FeedPurchaseLot> findPurchases(String feedTypeId, LocalDate asOf) {
        return jdbc.query("""
                SELECT id, feed_type_id, purchase_date, quantity_milli, total_cost_minor, created_at
                FROM feed_purchases
                WHERE feed_type_id = ? AND purchase_date <= ?
                ORDER BY purchase_date ASC, created_at ASC
                """,
                (rs, n) -> new FeedPurchaseLot(
                        rs.getString("id"), rs.getString("feed_type_id"),
                        LocalDate.parse(rs.getString("purchase_date")),
                        rs.getLong("quantity_milli"), rs.getLong("total_cost_minor"),
                        Instant.parse(rs.getString("created_at"))
                ), feedTypeId, asOf.toString());
    }

    public List<FeedUsageEvent> findUsages(String feedTypeId, LocalDate asOf) {
        return jdbc.query("""
                SELECT id, batch_id, feed_type_id, usage_date, quantity_milli, created_at
                FROM feed_usage
                WHERE feed_type_id = ? AND usage_date <= ?
                ORDER BY usage_date ASC, created_at ASC
                """,
                (rs, n) -> new FeedUsageEvent(
                        rs.getString("id"), rs.getString("batch_id"), rs.getString("feed_type_id"),
                        LocalDate.parse(rs.getString("usage_date")), rs.getLong("quantity_milli"),
                        Instant.parse(rs.getString("created_at"))
                ), feedTypeId, asOf.toString());
    }

    public List<FeedSaleEvent> findSales(String feedTypeId, LocalDate asOf) {
        return jdbc.query("""
                SELECT s.id, s.feed_type_id, s.sale_date, s.quantity_milli, s.created_at
                FROM feed_sales s
                WHERE s.feed_type_id = ? AND s.sale_date <= ?
                  AND NOT EXISTS (
                    SELECT 1 FROM transaction_reversals r
                    WHERE r.original_type = 'FEED_SALE' AND r.original_id = s.id
                  )
                ORDER BY s.sale_date, s.created_at, s.id
                """, (rs, n) -> new FeedSaleEvent(
                rs.getString("id"), rs.getString("feed_type_id"),
                LocalDate.parse(rs.getString("sale_date")), rs.getLong("quantity_milli"),
                Instant.parse(rs.getString("created_at"))
        ), feedTypeId, asOf.toString());
    }

    public void insertSale(String id, String farmId, String feedTypeId, String customerId,
                           LocalDate date, long quantityMilli, String unit, long unitPriceMinor,
                           long totalAmountMinor, Long costMinor, long knownCostMinor,
                           long unpricedQuantityMilli, String idempotencyKey, String now) {
        jdbc.update("""
                INSERT INTO feed_sales (
                    id, farm_id, feed_type_id, customer_id, sale_date, quantity_milli,
                    unit, unit_price_minor, total_amount_minor, cost_minor, known_cost_minor,
                    unpriced_quantity_milli, idempotency_key, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, farmId, feedTypeId, customerId, date.toString(), quantityMilli,
                unit, unitPriceMinor, totalAmountMinor, costMinor, knownCostMinor,
                unpricedQuantityMilli, idempotencyKey, now);
    }

    public void insertSaleAllocation(String id, String saleId, String lotType, String lotId,
                                     long quantityMilli, Long costMinor) {
        jdbc.update("""
                INSERT INTO feed_sale_allocations
                    (id, feed_sale_id, lot_type, lot_id, quantity_milli, cost_minor)
                VALUES (?, ?, ?, ?, ?, ?)
                """, id, saleId, lotType, lotId, quantityMilli, costMinor);
    }

    public List<FeedSaleResponse> findSaleHistory(String farmId, String feedTypeId, LocalDate asOf) {
        return jdbc.query("""
                SELECT s.id, s.feed_type_id, t.name AS feed_type_name, t.brand,
                       s.customer_id, c.name AS customer_name, s.sale_date, s.quantity_milli,
                       s.unit, s.unit_price_minor, s.total_amount_minor, s.cost_minor,
                       s.known_cost_minor, s.unpriced_quantity_milli, s.created_at,
                       EXISTS (SELECT 1 FROM transaction_reversals r
                               WHERE r.original_type='FEED_SALE' AND r.original_id=s.id) AS reversed
                FROM feed_sales s
                JOIN feed_types t ON t.id=s.feed_type_id AND t.farm_id=s.farm_id
                JOIN customers c ON c.id=s.customer_id AND c.farm_id=s.farm_id
                WHERE s.farm_id = ? AND (? IS NULL OR s.feed_type_id = ?)
                  AND (? IS NULL OR s.sale_date <= ?)
                ORDER BY s.sale_date DESC, s.created_at DESC, s.id DESC
                """, (rs, n) -> {
            String saleId = rs.getString("id");
            List<FeedSaleAllocationResponse> allocations = jdbc.query("""
                    SELECT lot_type, lot_id, quantity_milli, cost_minor
                    FROM feed_sale_allocations WHERE feed_sale_id = ? ORDER BY rowid
                    """, (allocation, row) -> {
                long cost = allocation.getLong("cost_minor");
                Long nullableCost = allocation.wasNull() ? null : cost;
                return new FeedSaleAllocationResponse(allocation.getString("lot_type"),
                        allocation.getString("lot_id"), allocation.getLong("quantity_milli"), nullableCost);
            }, saleId);
            long cost = rs.getLong("cost_minor");
            Long nullableCost = rs.wasNull() ? null : cost;
            return new FeedSaleResponse(saleId, rs.getString("feed_type_id"),
                    rs.getString("feed_type_name"), rs.getString("brand"),
                    rs.getString("customer_id"), rs.getString("customer_name"),
                    LocalDate.parse(rs.getString("sale_date")), rs.getLong("quantity_milli"),
                    rs.getString("unit"), rs.getLong("unit_price_minor"),
                    rs.getLong("total_amount_minor"), nullableCost,
                    rs.getLong("known_cost_minor"), rs.getLong("unpriced_quantity_milli"),
                    rs.getInt("reversed") == 1, rs.getString("created_at"), allocations);
        }, farmId, feedTypeId, feedTypeId,
                asOf == null ? null : asOf.toString(), asOf == null ? null : asOf.toString());
    }

    public FeedSaleResponse findSaleByIdempotencyKey(String farmId, String key) {
        List<FeedSaleResponse> rows = jdbc.query("""
                SELECT s.id, s.feed_type_id, t.name AS feed_type_name, t.brand,
                       s.customer_id, c.name AS customer_name, s.sale_date, s.quantity_milli,
                       s.unit, s.unit_price_minor, s.total_amount_minor, s.cost_minor,
                       s.known_cost_minor, s.unpriced_quantity_milli, s.created_at,
                       EXISTS (SELECT 1 FROM transaction_reversals r
                               WHERE r.original_type='FEED_SALE' AND r.original_id=s.id) AS reversed
                FROM feed_sales s
                JOIN feed_types t ON t.id=s.feed_type_id AND t.farm_id=s.farm_id
                JOIN customers c ON c.id=s.customer_id AND c.farm_id=s.farm_id
                WHERE s.farm_id=? AND s.idempotency_key=?
                """, (rs, n) -> {
            long cost = rs.getLong("cost_minor");
            Long nullableCost = rs.wasNull() ? null : cost;
            String saleId = rs.getString("id");
            List<FeedSaleAllocationResponse> allocations = jdbc.query("""
                    SELECT lot_type, lot_id, quantity_milli, cost_minor
                    FROM feed_sale_allocations WHERE feed_sale_id = ? ORDER BY id
                    """, (a, row) -> {
                long amount = a.getLong("cost_minor");
                return new FeedSaleAllocationResponse(a.getString("lot_type"), a.getString("lot_id"),
                        a.getLong("quantity_milli"), a.wasNull() ? null : amount);
            }, saleId);
            return new FeedSaleResponse(saleId, rs.getString("feed_type_id"), rs.getString("feed_type_name"),
                    rs.getString("brand"), rs.getString("customer_id"), rs.getString("customer_name"),
                    LocalDate.parse(rs.getString("sale_date")), rs.getLong("quantity_milli"),
                    rs.getString("unit"), rs.getLong("unit_price_minor"), rs.getLong("total_amount_minor"),
                    nullableCost, rs.getLong("known_cost_minor"), rs.getLong("unpriced_quantity_milli"),
                    rs.getInt("reversed") == 1, rs.getString("created_at"), allocations);
        }, farmId, key);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public FeedSaleResponse findSale(String farmId, String saleId) {
        return findSaleHistory(farmId, null, null).stream()
                .filter(sale -> sale.id().equals(saleId)).findFirst().orElse(null);
    }

    public boolean saleHasReversal(String saleId) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM transaction_reversals
                WHERE original_type='FEED_SALE' AND original_id=?
                """, Integer.class, saleId);
        return count != null && count > 0;
    }

    public boolean hasLaterFeedUseOrSale(String feedTypeId, LocalDate date, Instant createdAt) {
        Integer count = jdbc.queryForObject("""
                SELECT
                  (SELECT COUNT(*) FROM feed_usage
                   WHERE feed_type_id=? AND (usage_date>? OR (usage_date=? AND julianday(created_at)>julianday(?))))
                  +
                  (SELECT COUNT(*) FROM feed_sales s
                   WHERE s.feed_type_id=? AND (s.sale_date>? OR (s.sale_date=? AND julianday(s.created_at)>julianday(?)))
                     AND NOT EXISTS (SELECT 1 FROM transaction_reversals r
                       WHERE r.original_type='FEED_SALE' AND r.original_id=s.id))
                """, Integer.class, feedTypeId, date.toString(), date.toString(), createdAt.toString(),
                feedTypeId, date.toString(), date.toString(), createdAt.toString());
        return count != null && count > 0;
    }

    public LocalDate latestSaleDate(String feedTypeId) {
        List<String> dates = jdbc.query("""
                SELECT sale_date FROM feed_sales s
                WHERE feed_type_id = ?
                  AND NOT EXISTS (SELECT 1 FROM transaction_reversals r
                    WHERE r.original_type='FEED_SALE' AND r.original_id=s.id)
                ORDER BY sale_date DESC, created_at DESC LIMIT 1
                """, (rs, n) -> rs.getString(1), feedTypeId);
        return dates.isEmpty() ? null : LocalDate.parse(dates.get(0));
    }

    public LocalDate latestMovementDate(String feedTypeId) {
        List<String> dates = jdbc.query("""
                SELECT MAX(event_date) FROM (
                    SELECT purchase_date AS event_date FROM feed_purchases WHERE feed_type_id=?
                    UNION ALL SELECT effective_date FROM feed_opening_balances WHERE feed_type_id=?
                    UNION ALL SELECT usage_date FROM feed_usage WHERE feed_type_id=?
                    UNION ALL SELECT sale_date FROM feed_sales s WHERE feed_type_id=?
                      AND NOT EXISTS (SELECT 1 FROM transaction_reversals r
                        WHERE r.original_type='FEED_SALE' AND r.original_id=s.id)
                )
                """, (rs, n) -> rs.getString(1), feedTypeId, feedTypeId, feedTypeId, feedTypeId);
        return dates.isEmpty() || dates.get(0) == null ? null : LocalDate.parse(dates.get(0));
    }

    public void insertReversal(String id, String farmId, String saleId, String reason,
                               String actorUserId, String occurredAt) {
        jdbc.update("""
                INSERT INTO transaction_reversals
                    (id, farm_id, batch_id, original_type, original_id, operation_type,
                     replacement_type, replacement_id, reason, actor_user_id, occurred_at)
                VALUES (?, ?, NULL, 'FEED_SALE', ?, 'VOID', NULL, NULL, ?, ?, ?)
                """, id, farmId, saleId, reason, actorUserId, occurredAt);
    }

    public List<FeedUsageEvent> findBatchUsages(String batchId, LocalDate asOf) {
        return jdbc.query("""
                SELECT id, batch_id, feed_type_id, usage_date, quantity_milli, created_at
                FROM feed_usage
                WHERE batch_id = ? AND usage_date <= ?
                ORDER BY usage_date ASC, created_at ASC
                """,
                (rs, n) -> new FeedUsageEvent(
                        rs.getString("id"), rs.getString("batch_id"), rs.getString("feed_type_id"),
                        LocalDate.parse(rs.getString("usage_date")), rs.getLong("quantity_milli"),
                        Instant.parse(rs.getString("created_at"))
                ), batchId, asOf.toString());
    }

    public List<String> findBatchUsageUnits(String batchId, LocalDate from, LocalDate to) {
        return jdbc.queryForList("""
                SELECT DISTINCT t.unit
                FROM feed_usage u
                JOIN feed_types t ON t.id=u.feed_type_id
                WHERE u.batch_id=? AND u.usage_date BETWEEN ? AND ?
                ORDER BY t.unit
                """, String.class, batchId, from.toString(), to.toString());
    }

    public List<FeedUsageEvent> findBatchUsages(String batchId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT id, batch_id, feed_type_id, usage_date, quantity_milli, created_at
                FROM feed_usage
                WHERE batch_id = ? AND usage_date BETWEEN ? AND ?
                ORDER BY usage_date ASC, created_at ASC
                """,
                (rs, n) -> new FeedUsageEvent(
                        rs.getString("id"), rs.getString("batch_id"), rs.getString("feed_type_id"),
                        LocalDate.parse(rs.getString("usage_date")), rs.getLong("quantity_milli"),
                        Instant.parse(rs.getString("created_at"))
                ), batchId, from.toString(), to.toString());
    }

    public void insertPurchase(String id, String farmId, String feedTypeId, String supplierId,
                               LocalDate date, long quantityMilli, String unit, long totalCostMinor, String now) {
        jdbc.update("""
                INSERT INTO feed_purchases
                    (id, farm_id, feed_type_id, supplier_id, purchase_date,
                     quantity_milli, unit, total_cost_minor, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, farmId, feedTypeId, supplierId, date.toString(),
                quantityMilli, unit, totalCostMinor, now);
    }

    public void insertUsage(String id, String batchId, String feedTypeId,
                            LocalDate date, long quantityMilli, String reason, String now) {
        jdbc.update("""
                INSERT INTO feed_usage
                    (id, batch_id, feed_type_id, usage_date, quantity_milli, reason, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, id, batchId, feedTypeId, date.toString(), quantityMilli, reason, now);
    }

    public void insertExpense(String id, String farmId, long amountMinor, LocalDate date,
                              String referenceId, String description, String now) {
        jdbc.update("""
                INSERT INTO expenses
                    (id, farm_id, category, amount_minor, occurred_date,
                     reference_type, reference_id, description, created_at)
                VALUES (?, ?, 'FEED', ?, ?, 'FEED_PURCHASE', ?, ?, ?)
                """, id, farmId, amountMinor, date.toString(), referenceId, description, now);
    }

    public String batchFarmId(String batchId) {
        return jdbc.queryForObject("SELECT farm_id FROM batches WHERE id = ?", String.class, batchId);
    }

    public boolean batchBelongsToFarm(String batchId, String farmId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM batches WHERE id = ? AND farm_id = ?",
                Integer.class, batchId, farmId);
        return count != null && count == 1;
    }

    public String batchType(String batchId) {
        return jdbc.queryForObject("SELECT batch_type FROM batches WHERE id = ?", String.class, batchId);
    }

    public LocalDate batchPlacementDate(String batchId) {
        return LocalDate.parse(jdbc.queryForObject(
                "SELECT placement_date FROM batches WHERE id = ?", String.class, batchId));
    }

    public String batchStatus(String batchId) {
        return jdbc.queryForObject("SELECT status FROM batches WHERE id = ?", String.class, batchId);
    }

    public String farmId() {
        List<String> ids = jdbc.query("SELECT id FROM farms WHERE status = 'ACTIVE' ORDER BY created_at LIMIT 1",
                (rs, n) -> rs.getString("id"));
        if (ids.isEmpty()) throw new IllegalStateException("No active farm exists.");
        return ids.get(0);
    }

    public boolean supplierBelongsToFarm(String supplierId, String farmId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM suppliers WHERE id = ? AND farm_id = ? AND status = 'ACTIVE'",
                Integer.class, supplierId, farmId);
        return count != null && count == 1;
    }


    public boolean purchaseExists(String feedTypeId, String supplierId, LocalDate date, long quantityMilli, long costMinor) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM feed_purchases
                WHERE feed_type_id = ? AND supplier_id IS ? AND purchase_date = ?
                  AND quantity_milli = ? AND total_cost_minor = ?
                """, Integer.class, feedTypeId, supplierId, date.toString(), quantityMilli, costMinor);
        return count != null && count > 0;
    }

    public boolean usageExists(String batchId, String feedTypeId, LocalDate date, long quantityMilli, String reason) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM feed_usage
                WHERE batch_id = ? AND feed_type_id = ? AND usage_date = ?
                  AND quantity_milli = ? AND reason = ?
                """, Integer.class, batchId, feedTypeId, date.toString(), quantityMilli, reason);
        return count != null && count > 0;
    }

    public LocalDate latestUsageDate(String feedTypeId) {
        List<String> dates = jdbc.query(
                "SELECT usage_date FROM feed_usage WHERE feed_type_id = ? ORDER BY usage_date DESC, created_at DESC LIMIT 1",
                (rs, n) -> rs.getString("usage_date"), feedTypeId);
        return dates.isEmpty() ? null : LocalDate.parse(dates.get(0));
    }

    public LocalDate latestPurchaseDate(String feedTypeId) {
        List<String> dates = jdbc.query(
                "SELECT purchase_date FROM feed_purchases WHERE feed_type_id = ? ORDER BY purchase_date DESC, created_at DESC LIMIT 1",
                (rs, n) -> rs.getString("purchase_date"), feedTypeId);
        return dates.isEmpty() ? null : LocalDate.parse(dates.get(0));
    }

    public List<com.grantinofarms.poultry.dto.FeedUsageHistoryResponse> findUsageHistory(
            String farmId, String batchId, String feedTypeId, LocalDate from, LocalDate to,
            int limit, int offset) {
        return jdbc.query("""
                SELECT u.id, u.batch_id, b.code AS batch_code, u.feed_type_id,
                       t.name AS feed_type_name, t.brand, u.usage_date, u.quantity_milli,
                       t.unit, u.reason, u.created_at
                FROM feed_usage u
                JOIN batches b ON b.id = u.batch_id AND b.farm_id = ?
                JOIN feed_types t ON t.id = u.feed_type_id AND t.farm_id = b.farm_id
                WHERE (? IS NULL OR u.batch_id = ?)
                  AND (? IS NULL OR u.feed_type_id = ?)
                  AND (? IS NULL OR u.usage_date >= ?)
                  AND (? IS NULL OR u.usage_date <= ?)
                ORDER BY u.usage_date DESC, u.created_at DESC, u.id DESC
                LIMIT ? OFFSET ?
                """, (rs, rowNum) -> new com.grantinofarms.poultry.dto.FeedUsageHistoryResponse(
                rs.getString("id"), rs.getString("batch_id"), rs.getString("batch_code"),
                rs.getString("feed_type_id"), rs.getString("feed_type_name"), rs.getString("brand"),
                LocalDate.parse(rs.getString("usage_date")), rs.getLong("quantity_milli"),
                rs.getString("unit"), rs.getString("reason"), rs.getString("created_at")
        ), farmId, batchId, batchId, feedTypeId, feedTypeId,
                from == null ? null : from.toString(), from == null ? null : from.toString(),
                to == null ? null : to.toString(), to == null ? null : to.toString(), limit, offset);
    }

    public int countUsageHistory(String farmId, String batchId, String feedTypeId, LocalDate from, LocalDate to) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM feed_usage u
                JOIN batches b ON b.id = u.batch_id AND b.farm_id = ?
                JOIN feed_types t ON t.id = u.feed_type_id AND t.farm_id = b.farm_id
                WHERE (? IS NULL OR u.batch_id = ?)
                  AND (? IS NULL OR u.feed_type_id = ?)
                  AND (? IS NULL OR u.usage_date >= ?)
                  AND (? IS NULL OR u.usage_date <= ?)
                """, Integer.class, farmId, batchId, batchId, feedTypeId, feedTypeId,
                from == null ? null : from.toString(), from == null ? null : from.toString(),
                to == null ? null : to.toString(), to == null ? null : to.toString());
        return count == null ? 0 : count;
    }

}
