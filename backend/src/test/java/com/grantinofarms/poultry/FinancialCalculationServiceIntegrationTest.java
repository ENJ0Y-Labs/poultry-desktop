package com.grantinofarms.poultry;

import com.grantinofarms.poultry.dto.BatchResponse;
import com.grantinofarms.poultry.dto.ExpenseResponse;
import com.grantinofarms.poultry.repository.FarmRepository;
import com.grantinofarms.poultry.service.BirdCostService;
import com.grantinofarms.poultry.service.BirdPopulationService;
import com.grantinofarms.poultry.service.DashboardService;
import com.grantinofarms.poultry.service.ExpenseService;
import com.grantinofarms.poultry.service.FeedService;
import com.grantinofarms.poultry.service.FinancialCalculationService;
import com.grantinofarms.poultry.service.ReportService;
import com.grantinofarms.poultry.service.BatchService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

@SpringBootTest(properties = "poultry.auth-required=false")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class FinancialCalculationServiceIntegrationTest {
    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 15);
    private static final Path CORRECTED_DATABASE = copyCorrectedDatabase();

    @Autowired JdbcTemplate jdbc;
    @Autowired FarmRepository farms;
    @Autowired BatchService batches;
    @Autowired ExpenseService expenses;
    @Autowired FeedService feed;
    @Autowired BirdCostService birdCosts;
    @Autowired BirdPopulationService population;
    @Autowired FinancialCalculationService financials;
    @Autowired DashboardService dashboard;
    @Autowired ReportService reports;

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("poultry.database-path", () ->
                CORRECTED_DATABASE == null ? ":memory:" : CORRECTED_DATABASE.toString());
        registry.add("poultry.auth-required", () -> "false");
    }

    @BeforeEach
    void requireCorrectedDatabase() {
        assumeTrue(CORRECTED_DATABASE != null,
                "Set -Dpomas.regression.database=/path/to/poultry_corrected_FINAL.db to run corrected-database regressions.");
    }

    @Test
    void confirmedLayerTurkeyAndBroilerAcquisitionCostsAreIncludedOnce() {
        assertBatchAcquisitionCost("L-2026-002", 168_000_000L);
        assertBatchAcquisitionCost("TY-2026-001", 13_000_000L);
        assertBatchAcquisitionCost("B-2026-001", 21_000_000L);
    }

    @Test
    void layerInventoryPurchaseDuplicatesAreExcludedWithoutDeletingHistory() {
        String farmId = farms.findActive().id();
        List<String> duplicateIds = financials.duplicateInventoryExpenseIds(farmId, null, AS_OF);
        Set<String> duplicateSet = new HashSet<>(duplicateIds);

        List<ExpenseResponse> rows = expenses.list(null, AS_OF);
        long excludedAmount = rows.stream()
                .filter(row -> duplicateSet.contains(row.id()))
                .mapToLong(ExpenseResponse::amountMinor)
                .sum();

        assertThat(duplicateIds).hasSize(12);
        assertThat(excludedAmount).isEqualTo(10_580_000L);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM expenses
                WHERE batch_id = (SELECT id FROM batches WHERE code = 'L-2026-002')
                """, Integer.class)).isEqualTo(12);

        @SuppressWarnings("unchecked")
        List<ExpenseResponse> reportExpenses = (List<ExpenseResponse>) reports.farm(AS_OF).get("expenses");
        assertThat(reportExpenses).noneMatch(row -> duplicateSet.contains(row.id()));
        assertThat(reportExpenses).hasSize((int) financials.farmToDate(farmId, AS_OF).expenseCount());
        assertThat(expenses.list(null, AS_OF)).filteredOn(row -> duplicateSet.contains(row.id()))
                .hasSize(12);
    }

    @Test
    void feedConsumptionAndExpenseLedgerReconcileIntoBatchProfit() {
        BatchResponse layer = batch("L-2026-002");
        var summary = financials.batchToDate(layer.id(), AS_OF);
        var feedCost = feed.batchCost(layer.id(), AS_OF);
        var birdCost = birdCosts.get(layer.id(), AS_OF);

        List<String> duplicateIds = financials.duplicateInventoryExpenseIds(layer.farmId(), null, AS_OF);
        Set<String> duplicateSet = new HashSet<>(duplicateIds);
        long batchLedgerExpenses = expenses.list(layer.id(), AS_OF).stream()
                .filter(row -> !duplicateSet.contains(row.id()))
                .filter(row -> !"FEED_PURCHASE".equals(row.referenceType()))
                .mapToLong(ExpenseResponse::amountMinor)
                .sum();
        long additionalNonFeedCosts = jdbc.queryForObject("""
                SELECT COALESCE(SUM(amount_minor), 0)
                FROM bird_cost_events
                WHERE batch_id = ? AND event_type = 'ADDITIONAL_COST'
                  AND event_date <= ?
                  AND (reason IS NULL OR reason NOT LIKE 'Feed usage:%')
                """, Long.class, layer.id(), AS_OF.toString());

        long expected = Math.addExact(layer.purchaseCostMinor(), batchLedgerExpenses);
        expected = Math.addExact(expected, additionalNonFeedCosts);
        expected = Math.addExact(expected, feedCost.knownFeedCostMinor());
        expected = Math.addExact(expected, birdCost.transferInCostMinor());
        if (birdCost.transferOutCostMinor() != null) {
            expected = Math.subtractExact(expected, birdCost.transferOutCostMinor());
        }

        assertThat(summary.knownExpensesMinor()).isEqualTo(expected);
        assertThat(summary.knownExpensesMinor()).isGreaterThanOrEqualTo(layer.purchaseCostMinor());
        assertThat(feedCost.consumedQuantityMilli()).isGreaterThan(0L);

        Map<String, Object> dashboardBatch = dashboard.batch(layer.id(), AS_OF);
        assertThat(dashboardBatch.get("knownExpensesMinor")).isEqualTo(summary.knownExpensesMinor());
        assertThat(dashboardBatch.get("expensesMinor")).isEqualTo(summary.expensesMinor());
        if (Boolean.TRUE.equals(dashboardBatch.get("expensesComplete"))) {
            assertThat(dashboardBatch.get("profitMinor")).isEqualTo(
                    ((Number) dashboardBatch.get("revenueMinor")).longValue()
                            - ((Number) dashboardBatch.get("expensesMinor")).longValue());
        } else {
            assertThat(dashboardBatch.get("profitMinor")).isNull();
        }

        Map<String, Object> report = reports.batch(layer.id(), AS_OF);
        @SuppressWarnings("unchecked")
        Map<String, Object> reportCosts = (Map<String, Object>) report.get("costs");
        assertThat(reportCosts.get("expensesMinor")).isEqualTo(dashboardBatch.get("expensesMinor"));
        assertThat(reportCosts.get("knownExpensesMinor")).isEqualTo(dashboardBatch.get("knownExpensesMinor"));
        assertThat(reportCosts.get("minimumLossMinor")).isEqualTo(dashboardBatch.get("minimumLossMinor"));
        assertThat(report.get("profitMinor")).isEqualTo(dashboardBatch.get("profitMinor"));
        assertThat(report.get("minimumLossMinor")).isEqualTo(dashboardBatch.get("minimumLossMinor"));
    }

    @Test
    void turkeyMortalityAndCurrentPopulationMatchThePopulationLedger() {
        BatchResponse turkey = batch("TY-2026-001");
        var populationSnapshot = population.get(turkey.id(), AS_OF);
        Map<String, Object> dashboardBatch = dashboard.batch(turkey.id(), AS_OF);

        long mortality = jdbc.queryForObject("""
                SELECT COALESCE(SUM(quantity), 0)
                FROM bird_population_events
                WHERE batch_id = ? AND event_type = 'MORTALITY' AND event_date <= ?
                """, Long.class, turkey.id(), AS_OF.toString());

        long culling = populationEventTotal(turkey.id(), "CULLING");
        long sold = populationEventTotal(turkey.id(), "SOLD");
        long transferIn = populationEventTotal(turkey.id(), "TRANSFER_IN");
        long transferOut = populationEventTotal(turkey.id(), "TRANSFER_OUT");
        long adjustments = jdbc.queryForObject("""
                SELECT COALESCE(SUM(difference), 0)
                FROM bird_population_adjustments
                WHERE batch_id = ? AND effective_date <= ?
                """, Long.class, turkey.id(), AS_OF.toString());
        long expectedCurrent = turkey.initialBirdCount() - mortality - culling - sold
                + transferIn - transferOut + adjustments;

        assertThat((long) populationSnapshot.mortality()).isEqualTo(mortality);
        assertThat((long) populationSnapshot.currentBirds()).isEqualTo(expectedCurrent);
        assertThat(dashboardBatch.get("population")).isEqualTo(populationSnapshot);
    }

    @Test
    void farmUmbrellaTotalsAggregateEachBatchLedgerOnce() {
        String farmId = farms.findActive().id();
        Map<String, Object> farmDashboard = dashboard.farm(AS_OF);
        var summary = financials.farmToDate(farmId, AS_OF);

        long revenue = jdbc.queryForObject("""
                SELECT COALESCE(SUM(total_amount_minor), 0)
                FROM sales WHERE farm_id = ? AND sale_date <= ?
                """, Long.class, farmId, AS_OF.toString());

        long expectedBirds = batches.list().stream()
                .filter(batch -> !"CANCELLED".equals(batch.status()))
                .filter(batch -> !batch.placementDate().isAfter(AS_OF))
                .mapToLong(batch -> population.get(batch.id(), AS_OF).currentBirds())
                .sum();

        assertThat(farmDashboard.get("revenueMinor")).isEqualTo(revenue);
        assertThat(farmDashboard.get("totalBirds")).isEqualTo(expectedBirds);
        assertThat(farmDashboard.get("knownExpensesMinor")).isEqualTo(summary.knownExpensesMinor());
        assertThat(farmDashboard.get("expensesMinor")).isEqualTo(summary.expensesMinor());
        assertThat(farmDashboard.get("expensesComplete")).isEqualTo(summary.complete());
        Map<String, Object> farmReport = reports.farm(AS_OF);
        @SuppressWarnings("unchecked")
        Map<String, Object> farmReportSummary = (Map<String, Object>) farmReport.get("farmSummary");
        assertThat(farmReportSummary.get("knownExpensesMinor")).isEqualTo(farmDashboard.get("knownExpensesMinor"));
        assertThat(farmReport.get("profitMinor")).isEqualTo(farmDashboard.get("profitMinor"));
        assertThat(farmReport.get("minimumLossMinor")).isEqualTo(farmDashboard.get("minimumLossMinor"));

        // L-2026-001 has no recorded original purchase cost. Farm profit must
        // remain unavailable rather than treating that missing cost as zero.
        assertThat(summary.complete()).isFalse();
        assertThat(farmDashboard.get("profitMinor")).isNull();
    }

    private void assertBatchAcquisitionCost(String code, long expectedMinor) {
        BatchResponse batch = batch(code);
        assertThat(batch.purchaseCostMinor()).isEqualTo(expectedMinor);

        var summary = financials.batchToDate(batch.id(), AS_OF);
        var feedCost = feed.batchCost(batch.id(), AS_OF);
        var birdCost = birdCosts.get(batch.id(), AS_OF);
        Set<String> duplicateIds = new HashSet<>(
                financials.duplicateInventoryExpenseIds(batch.farmId(), null, AS_OF));
        long ledgerExpenses = expenses.list(batch.id(), AS_OF).stream()
                .filter(row -> !duplicateIds.contains(row.id()))
                .mapToLong(ExpenseResponse::amountMinor)
                .sum();
        long additionalNonFeedCosts = jdbc.queryForObject("""
                SELECT COALESCE(SUM(amount_minor), 0)
                FROM bird_cost_events
                WHERE batch_id = ? AND event_type = 'ADDITIONAL_COST'
                  AND event_date <= ?
                  AND (reason IS NULL OR reason NOT LIKE 'Feed usage:%')
                """, Long.class, batch.id(), AS_OF.toString());

        long expected = Math.addExact(expectedMinor, ledgerExpenses);
        expected = Math.addExact(expected, additionalNonFeedCosts);
        expected = Math.addExact(expected, feedCost.knownFeedCostMinor());
        expected = Math.addExact(expected, birdCost.transferInCostMinor());
        if (birdCost.transferOutCostMinor() != null) {
            expected = Math.subtractExact(expected, birdCost.transferOutCostMinor());
        }

        assertThat(summary.knownExpensesMinor()).isEqualTo(expected);
    }

    private long populationEventTotal(String batchId, String eventType) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(quantity), 0)
                FROM bird_population_events
                WHERE batch_id = ? AND event_type = ? AND event_date <= ?
                """, Long.class, batchId, eventType, AS_OF.toString());
    }

    private BatchResponse batch(String code) {
        return batches.list().stream()
                .filter(row -> row.code().equals(code))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Missing corrected-database batch " + code));
    }

    private static Path copyCorrectedDatabase() {
        String configured = System.getProperty("pomas.regression.database");
        if (configured == null || configured.isBlank()) {
            configured = System.getenv("POMAS_REGRESSION_DATABASE");
        }
        if (configured == null || configured.isBlank()) return null;
        Path source = Path.of(configured).toAbsolutePath().normalize();
        if (!Files.isRegularFile(source)) {
            throw new IllegalStateException("Corrected regression database does not exist: " + source);
        }
        try {
            Path copy = Files.createTempFile("pomas-financial-regression-", ".db");
            Files.copy(source, copy, StandardCopyOption.REPLACE_EXISTING);
            copy.toFile().deleteOnExit();
            return copy;
        } catch (IOException error) {
            throw new ExceptionInInitializerError(error);
        }
    }
}
