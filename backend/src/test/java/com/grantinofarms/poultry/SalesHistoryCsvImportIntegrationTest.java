package com.grantinofarms.poultry;

import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:file:sales-history-import-test?mode=memory&cache=shared"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class SalesHistoryCsvImportIntegrationTest {
    @Autowired FarmService farmService;
    @Autowired HouseService houseService;
    @Autowired BatchService batchService;
    @Autowired EggManagementService eggService;
    @Autowired BroilerProductionService broilerService;
    @Autowired SalesService salesService;
    @Autowired SalesHistoryCsvImportService importer;
    @Autowired CustomerService customerService;
    @Autowired BirdPopulationService populationService;
    @Autowired JdbcTemplate jdbc;

    @Test
    void importsLayerSaleThroughNormalSaleServiceAndExactRetryIsIdempotent() {
        var layer = setupLayer();
        eggService.addCollection(layer.id(), new EggCollectionRequest(
                LocalDate.of(2026, 1, 2), 120, 4, "Historical collection"));

        CsvImportRequest request = request(row(
                "GRANTINO-2026-0001", layer.code(), "EGG", "2026-01-03",
                "Market Buyer", "0.5", "3000.00", "false"));

        Map<String, Object> preview = importer.preview(request);
        assertThat((Integer) preview.get("rejected")).isZero();
        assertThat(((Number) preview.get("totalAmountMinor")).longValue()).isEqualTo(150_000L);

        Map<String, Object> result = importer.importRecords(request);
        assertThat(((Number) result.get("imported")).intValue()).isEqualTo(1);
        assertThat(eggService.sales(layer.id(), LocalDate.of(2026, 1, 3))).hasSize(1);
        assertThat(salesService.list(null, null, "EGG", LocalDate.of(2026, 1, 3))).hasSize(1);
        assertThat(customerService.list()).extracting(CustomerResponse::name).containsExactly("Market Buyer");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sales_import_references", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE entity_type = 'EGG_SALE'", Integer.class)).isEqualTo(1);
        assertThat(importer.history()).hasSize(1);
        assertThat(importer.history().get(0).externalReference()).isEqualTo("GRANTINO-2026-0001");

        Map<String, Object> retry = importer.importRecords(request);
        assertThat(((Number) retry.get("imported")).intValue()).isZero();
        assertThat(((Number) retry.get("duplicates")).intValue()).isEqualTo(1);
        assertThat(eggService.sales(layer.id(), LocalDate.of(2026, 1, 3))).hasSize(1);
    }

    @Test
    void importsTurkeyBirdSalesThroughPopulationAndCommonSalesLedgers() {
        var turkey = setupTurkey();
        CsvImportRequest request = request(row(
                "GRANTINO-TURKEY-0001", turkey.code(), "TURKEY", "2026-01-10",
                "Turkey Buyer", "3", "400.00", "false"));

        Map<String, Object> result = importer.importRecords(request);
        assertThat(((Number) result.get("imported")).intValue()).isEqualTo(1);
        assertThat(populationService.get(turkey.id(), LocalDate.of(2026, 1, 10)).currentBirds()).isEqualTo(7);
        assertThat(salesService.list(null, null, "TURKEY", LocalDate.of(2026, 1, 10))).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM bird_sales WHERE batch_id = ?",
                Integer.class, turkey.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM bird_population_events WHERE batch_id = ? AND event_type = 'SOLD'",
                Integer.class, turkey.id())).isEqualTo(1);
    }

    @Test
    void rejectsInvalidBatchTypeInsufficientEggsAndConflictingExternalReferenceBeforeWriting() {
        var layer = setupLayer();
        CsvImportRequest wrongType = request(row(
                "REF-1", layer.code(), "BROILER", "2026-01-03",
                "Buyer", "1", "100.00", "false"));
        assertThat(((Number) importer.preview(wrongType).get("rejected")).intValue()).isEqualTo(1);

        CsvImportRequest noEggStock = request(row(
                "REF-2", layer.code(), "EGG", "2026-01-03",
                "Buyer", "1", "100.00", "false"));
        assertThat(((Number) importer.preview(noEggStock).get("rejected")).intValue()).isEqualTo(1);

        eggService.addCollection(layer.id(), new EggCollectionRequest(
                LocalDate.of(2026, 1, 2), 60, 0, null));
        CsvImportRequest original = request(row(
                "REF-3", layer.code(), "EGG", "2026-01-03",
                "Buyer", "1", "100.00", "false"));
        importer.importRecords(original);

        CsvImportRequest changedReference = request(row(
                "REF-3", layer.code(), "EGG", "2026-01-03",
                "Buyer", "1.5", "100.00", "false"));
        assertThat(((Number) importer.preview(changedReference).get("rejected")).intValue()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sales", Integer.class)).isEqualTo(1);
    }

    @Test
    void similarSalesWithDifferentExternalReferencesAreWarningsRatherThanAutomaticSkips() {
        var layer = setupLayer();
        eggService.addCollection(layer.id(), new EggCollectionRequest(
                LocalDate.of(2026, 1, 2), 120, 0, null));
        CsvImportRequest request = request(
                row("POSSIBLE-DUP-1", layer.code(), "EGG", "2026-01-03", "Buyer", "1", "100.00", "false"),
                row("POSSIBLE-DUP-2", layer.code(), "EGG", "2026-01-03", "Buyer", "1", "100.00", "false")
        );

        Map<String, Object> preview = importer.preview(request);
        assertThat(((Number) preview.get("rejected")).intValue()).isZero();
        assertThat(((Number) preview.get("duplicates")).intValue()).isZero();
        assertThat(((Number) preview.get("warnings")).intValue()).isGreaterThanOrEqualTo(1);
        assertThat(((List<Map<String, Object>>) preview.get("rows")).get(1).get("warnings").toString())
                .contains("identical sale appears earlier");
    }

    @Test
    void acceptsSalesCsvWithoutTheOptionalBelowTargetColumn() {
        var layer = setupLayer();
        eggService.addCollection(layer.id(), new EggCollectionRequest(
                LocalDate.of(2026, 1, 2), 60, 0, null));
        CsvImportRequest request = new CsvImportRequest("sales", List.of(Map.of(
                "external_reference", "OPTIONAL-FLAG-1",
                "batch_code", layer.code(),
                "sale_type", "EGG",
                "sale_date", "2026-01-03",
                "customer_name", "Optional Flag Buyer",
                "quantity", "1",
                "unit_price_naira", "100.00"
        )));

        assertThat(((Number) importer.preview(request).get("rejected")).intValue()).isZero();
        assertThat(((Number) importer.importRecords(request).get("imported")).intValue()).isEqualTo(1);
    }

    @Test
    void failedNormalSaleAuditRollsBackEveryImportedLedgerAndReference() {
        var broiler = setupBroiler();
        jdbc.execute("""
                CREATE TRIGGER reject_imported_bird_sale_audit
                BEFORE INSERT ON audit_logs
                WHEN NEW.entity_type = 'BIRD_SALE'
                BEGIN
                    SELECT RAISE(ABORT, 'forced audit failure');
                END
                """);

        CsvImportRequest request = request(row(
                "BROILER-ROLLBACK-1", broiler.code(), "BROILER", "2026-01-10",
                "Rollback Buyer", "10", "250.00", "false"));

        assertThatThrownBy(() -> importer.importRecords(request))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("CSV row 2");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sales", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM bird_sales", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM bird_population_events WHERE event_type = 'SOLD'", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sales_import_references", Integer.class)).isZero();
        assertThat(customerService.list()).isEmpty();
        assertThat(populationService.get(broiler.id(), LocalDate.of(2026, 1, 10)).currentBirds()).isEqualTo(100);
    }

    private CsvImportRequest request(Map<String, String>... records) {
        return new CsvImportRequest("sales", List.of(records));
    }

    private Map<String, String> row(String reference, String batchCode, String type, String date,
                                    String customer, String quantity, String price, String confirmedBelowTarget) {
        return Map.of(
                "external_reference", reference,
                "batch_code", batchCode,
                "sale_type", type,
                "sale_date", date,
                "customer_name", customer,
                "quantity", quantity,
                "unit_price_naira", price,
                "confirmed_below_target", confirmedBelowTarget
        );
    }

    private BatchResponse setupLayer() {
        setupFarm();
        var house = houseService.create(new HouseCreateRequest("Layer House", "LH1", null));
        return batchService.create(new BatchCreateRequest(
                "LAYER", LocalDate.of(2026, 1, 1), house.id(), 500, null, 5_000_000L));
    }

    private BatchResponse setupBroiler() {
        setupFarm();
        var house = houseService.create(new HouseCreateRequest("Broiler House", "BH1", null));
        return batchService.create(new BatchCreateRequest(
                "BROILER", LocalDate.of(2026, 1, 1), house.id(), 100, null, 1_000_000L));
    }

    private BatchResponse setupTurkey() {
        setupFarm();
        var house = houseService.create(new HouseCreateRequest("Turkey House", "TH1", null));
        return batchService.create(new BatchCreateRequest(
                "TURKEY", LocalDate.of(2026, 1, 1), house.id(), 10, null, 100_000L));
    }

    private void setupFarm() {
        farmService.create(new FarmCreateRequest(
                "Grantino Farms", "Port Harcourt", "Africa/Lagos", "NGN"));
    }
}
