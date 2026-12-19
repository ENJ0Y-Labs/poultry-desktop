package com.grantinofarms.poultry;

import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.service.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:file:feed-sales-test?mode=memory&cache=shared"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class FeedSalesIntegrationTest {
    @Autowired AuthService authService;
    @Autowired FarmService farmService;
    @Autowired HouseService houseService;
    @Autowired BatchService batchService;
    @Autowired FeedService feedService;
    @Autowired SalesService salesService;
    @Autowired DashboardService dashboardService;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void setUpAdministrator() {
        var admin = authService.setup(new AuthSetupRequest(
                "feed-sales-admin", "feed-sales-admin@example.test",
                "SecureTestPassword123!", "Feed Sales Admin"));
        CurrentUserContext.set(String.valueOf(admin.get("id")), "ADMINISTRATOR");
        farmService.create(new FarmCreateRequest(
                "Grantino Farms", "Port Harcourt", "Africa/Lagos", "NGN"));
    }

    @AfterEach
    void clearCurrentUser() {
        CurrentUserContext.clear();
    }

    @Test
    void saleUsesFifoAndUnknownOpeningCostStaysUnknownThroughReportsAndReversal() {
        var type = feedService.createType(new FeedTypeCreateRequest("Layer Mash", "bag", "LAYER"));
        feedService.createOpeningBalance(new FeedOpeningBalanceRequest(
                type.id(), LocalDate.of(2026, 1, 1), new BigDecimal("2"), "bag", "Opening count"));
        feedService.purchase(new FeedPurchaseRequest(
                type.id(), null, LocalDate.of(2026, 1, 2), new BigDecimal("5"), "bag", 25_000L));

        var request = new FeedSaleRequest(type.id(), LocalDate.of(2026, 1, 3),
                new BigDecimal("3"), "Neighbour Farm", 10_000L);
        var sale = feedService.createSale(request, "feed-sale-idempotency-001");
        var retry = feedService.createSale(request, "feed-sale-idempotency-001");

        assertThat(retry.id()).isEqualTo(sale.id());
        assertThat(sale.totalAmountMinor()).isEqualTo(30_000L);
        assertThat(sale.costMinor()).isNull();
        assertThat(sale.knownCostMinor()).isEqualTo(5_000L);
        assertThat(sale.unpricedQuantityMilli()).isEqualTo(2_000L);
        assertThat(sale.allocations()).hasSize(2);
        assertThat(sale.allocations().get(0).lotType()).isEqualTo("OPENING");
        assertThat(sale.allocations().get(0).costMinor()).isNull();
        assertThat(sale.allocations().get(1).lotType()).isEqualTo("PURCHASE");
        assertThat(sale.allocations().get(1).costMinor()).isEqualTo(5_000L);

        assertThatThrownBy(() -> jdbc.update(
                "UPDATE feed_sales SET total_amount_minor=1 WHERE id=?", sale.id()))
                .hasMessageContaining("FEED_SALES_APPEND_ONLY");
        assertThatThrownBy(() -> jdbc.update(
                "DELETE FROM feed_sale_allocations WHERE feed_sale_id=?", sale.id()))
                .hasMessageContaining("FEED_SALE_ALLOCATIONS_APPEND_ONLY");

        var inventory = feedService.inventory(LocalDate.of(2026, 1, 3)).stream()
                .filter(row -> row.feedTypeId().equals(type.id())).findFirst().orElseThrow();
        assertThat(inventory.soldQuantityMilli()).isEqualTo(3_000L);
        assertThat(inventory.remainingQuantityMilli()).isEqualTo(4_000L);
        assertThat(inventory.remainingCostMinor()).isEqualTo(20_000L);
        assertThat(inventory.consumedQuantityMilli()).isZero();

        var commonSales = salesService.list(null, null, "FEED", LocalDate.of(2026, 1, 3));
        assertThat(commonSales).hasSize(1);
        assertThat(commonSales.get(0).saleType()).isEqualTo("FEED");
        assertThat(commonSales.get(0).batchId()).isNull();
        assertThat(commonSales.get(0).costMinor()).isNull();

        var dashboard = dashboardService.farm(LocalDate.of(2026, 1, 3));
        assertThat(((Number) dashboard.get("revenueMinor")).longValue()).isEqualTo(30_000L);
        assertThat(dashboard.get("profitMinor")).isNull();
        assertThat(dashboard.get("expensesComplete")).isEqualTo(false);

        var reversed = feedService.reverseSale(sale.id(), new FeedSaleReversalRequest("Buyer cancelled dispatch"));
        assertThat(reversed.reversed()).isTrue();
        var restored = feedService.inventory(LocalDate.of(2026, 1, 3)).stream()
                .filter(row -> row.feedTypeId().equals(type.id())).findFirst().orElseThrow();
        assertThat(restored.soldQuantityMilli()).isZero();
        assertThat(restored.remainingQuantityMilli()).isEqualTo(7_000L);
        assertThat(restored.remainingCostMinor()).isNull();
        assertThat(((Number) dashboardService.farm(LocalDate.of(2026, 1, 3)).get("revenueMinor")).longValue()).isZero();
        assertThat(salesService.list(null, null, "FEED", LocalDate.of(2026, 1, 3)).get(0).reversed()).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM feed_sale_allocations WHERE feed_sale_id=?", Integer.class, sale.id())).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM transaction_reversals
                WHERE original_type='FEED_SALE' AND original_id=?
                """, Integer.class, sale.id())).isEqualTo(1);
    }

    @Test
    void rejectsOversellingAndIdempotencyKeyReuseWithDifferentFacts() {
        var type = feedService.createType(new FeedTypeCreateRequest("Broiler Starter", "bag", "BROILER"));
        feedService.purchase(new FeedPurchaseRequest(
                type.id(), null, LocalDate.of(2026, 1, 1), new BigDecimal("2"), "bag", 20_000L));

        var request = new FeedSaleRequest(type.id(), LocalDate.of(2026, 1, 2),
                BigDecimal.ONE, "Buyer", 12_000L);
        var first = feedService.createSale(request, "feed-sale-idempotency-002");

        assertThatThrownBy(() -> feedService.createSale(new FeedSaleRequest(
                type.id(), LocalDate.of(2026, 1, 2), new BigDecimal("1.5"), "Buyer", 12_000L),
                "feed-sale-idempotency-002"))
                .hasMessageContaining("already used for different sale details");

        assertThatThrownBy(() -> feedService.createSale(new FeedSaleRequest(
                type.id(), LocalDate.of(2026, 1, 3), new BigDecimal("2"), "Another Buyer", 12_000L),
                "feed-sale-idempotency-003"))
                .hasMessageContaining("Insufficient feed inventory");

        assertThat(feedService.sales(LocalDate.of(2026, 1, 3))).hasSize(1);
        assertThat(feedService.inventory(LocalDate.of(2026, 1, 3)).get(0).remainingQuantityMilli())
                .isEqualTo(1_000L);
        assertThat(first.id()).isNotBlank();
    }

    @Test
    void reversalIsRejectedWhenLaterInternalUsageDependsOnTheSaleFifoAllocation() {
        var house = houseService.create(new HouseCreateRequest("Feed Sales House", "FSH1", null));
        var batch = batchService.create(new BatchCreateRequest(
                "BROILER", LocalDate.of(2026, 1, 1), house.id(), 100, null, 1_000_000L));
        var type = feedService.createType(new FeedTypeCreateRequest("Grower Feed", "bag", "BROILER"));
        feedService.purchase(new FeedPurchaseRequest(
                type.id(), null, LocalDate.of(2026, 1, 1), new BigDecimal("5"), "bag", 50_000L));
        var sale = feedService.createSale(new FeedSaleRequest(type.id(),
                LocalDate.of(2026, 1, 2), new BigDecimal("2"), "External Farm", 15_000L),
                "feed-sale-idempotency-004");
        feedService.use(batch.id(), new FeedUsageRequest(
                type.id(), LocalDate.of(2026, 1, 3), BigDecimal.ONE, "bag", "Morning feed"));

        assertThatThrownBy(() -> feedService.reverseSale(sale.id(),
                new FeedSaleReversalRequest("Wrong quantity")))
                .hasMessageContaining("A later feed usage or sale depends on this allocation");
        assertThat(feedService.sales(LocalDate.of(2026, 1, 3)).get(0).reversed()).isFalse();
        assertThat(feedService.inventory(LocalDate.of(2026, 1, 3)).get(0).remainingQuantityMilli())
                .isEqualTo(2_000L);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM transaction_reversals WHERE original_type='FEED_SALE'",
                Integer.class)).isZero();
    }
}
