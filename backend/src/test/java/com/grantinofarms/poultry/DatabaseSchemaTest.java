package com.grantinofarms.poultry;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:./target/schema-test.db?foreign_keys=on&journal_mode=WAL&synchronous=FULL",
        "poultry.database-path=:memory:"
})
class DatabaseSchemaTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void flywayCreatesStageOneTablesAndConstraints() {
        List<String> expectedTables = List.of(
                "farms",
                "users",
                "houses",
                "suppliers",
                "supplier_phone_numbers",
                "batches",
                "bird_purchases",
                "audit_logs",
                "batch_code_sequences",
                "farm_settings",
                "water_container_sizes",
                "bird_population_events",
                "bird_population_adjustments",
                "bird_cost_events",
                "feed_types",
                "feed_purchases",
                "feed_usage",
                "expenses",
                "daily_records",
                "water_usage",
                "health_records",
                "drug_records",
                "vaccination_records",
                "egg_collections",
                "egg_sales",
                "weight_records",
                "bird_sales",
                "pricing_margin_history",
                "customers",
                "sales",
                "inventory_items",
                "inventory_movements",
                "user_sessions"
        );

        for (String table : expectedTables) {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?",
                    Integer.class,
                    table
            );
            assertThat(count).isEqualTo(1);
        }

        Integer flywaySuccess = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1",
                Integer.class
        );
        assertThat(flywaySuccess).isGreaterThanOrEqualTo(29);
    }


    @Test
    void suppliersSupportOrderedPhoneNumbersAndRejectDuplicateNumbers() {
        String farmId = UUID.randomUUID().toString();
        String supplierId = UUID.randomUUID().toString();
        String now = "2026-12-03T00:00:00Z";
        jdbcTemplate.update(
                "INSERT INTO farms (id, name, timezone, currency, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                farmId, "Supplier Phone Test Farm", "Africa/Lagos", "NGN", "ACTIVE", now, now);
        jdbcTemplate.update("""
                INSERT INTO suppliers(id,farm_id,name,supplier_type,phone,email,address,notes,status,created_at,updated_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)
                """, supplierId, farmId, "Test Supplier", "SUPPLIER", "+2348000000000",
                null, null, null, "ACTIVE", now, now);
        jdbcTemplate.update("""
                INSERT INTO supplier_phone_numbers(id,supplier_id,phone_number,position,created_at)
                VALUES(?,?,?,?,?)
                """, UUID.randomUUID().toString(), supplierId, "+2348000000000", 0, now);
        jdbcTemplate.update("""
                INSERT INTO supplier_phone_numbers(id,supplier_id,phone_number,position,created_at)
                VALUES(?,?,?,?,?)
                """, UUID.randomUUID().toString(), supplierId, "+2348111111111", 1, now);

        assertThat(jdbcTemplate.query(
                "SELECT phone_number FROM supplier_phone_numbers WHERE supplier_id=? ORDER BY position",
                (rs, rowNum) -> rs.getString("phone_number"), supplierId))
                .containsExactly("+2348000000000", "+2348111111111");

        assertThatThrownBy(() -> jdbcTemplate.update("""
                INSERT INTO supplier_phone_numbers(id,supplier_id,phone_number,position,created_at)
                VALUES(?,?,?,?,?)
                """, UUID.randomUUID().toString(), supplierId, "+2348000000000", 2, now))
                .isInstanceOf(Exception.class);
    }

    @Test
    void applicationSettingsCheckConstraintAcceptsAllSupportedStartPagesAndRejectsUnknownValues() {
        String farmId = UUID.randomUUID().toString();
        String now = "2026-10-26T00:00:00Z";
        jdbcTemplate.update(
                "INSERT INTO farms (id, name, timezone, currency, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                farmId, "Start Page Test Farm", "Africa/Lagos", "NGN", "ACTIVE", now, now);
        jdbcTemplate.update(
                "INSERT INTO application_settings (farm_id, created_at, updated_at) VALUES (?, ?, ?)",
                farmId, now, now);

        for (String page : List.of("dashboard", "flocks", "daily-work", "feed-stock",
                "health", "production", "sales-money", "reports", "settings")) {
            jdbcTemplate.update("UPDATE application_settings SET start_page = ? WHERE farm_id = ?", page, farmId);
            assertThat(jdbcTemplate.queryForObject(
                    "SELECT start_page FROM application_settings WHERE farm_id = ?", String.class, farmId))
                    .isEqualTo(page);
        }

        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE application_settings SET start_page = 'unknown-page' WHERE farm_id = ?", farmId))
                .isInstanceOf(Exception.class);
    }

    @Test
    void inventorySupportsItemsAndMovementReasons() {
        List<String> houseColumns = jdbcTemplate.query(
                "PRAGMA table_info(houses)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(houseColumns).contains("house_type");

        List<String> batchColumns = jdbcTemplate.query("PRAGMA table_info(batches)", (rs, rowNum) -> rs.getString("name"));
        assertThat(batchColumns).contains("population_count_status");
        assertThat(jdbcTemplate.queryForObject("SELECT dflt_value FROM pragma_table_info('batches') WHERE name='population_count_status'", String.class)).contains("ESTIMATED");

        List<String> adjustmentColumns = jdbcTemplate.query("PRAGMA table_info(bird_population_adjustments)", (rs, rowNum) -> rs.getString("name"));
        assertThat(adjustmentColumns).contains("effective_date", "previous_count", "new_count", "difference", "reason", "user_id", "created_at");

        List<String> itemColumns = jdbcTemplate.query(
                "PRAGMA table_info(inventory_items)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(itemColumns).contains("name", "category", "unit", "reorder_level", "status");

        List<String> feedTypeColumns = jdbcTemplate.query(
                "PRAGMA table_info(feed_types)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(feedTypeColumns).contains("kg_per_unit");

        List<String> movementColumns = jdbcTemplate.query(
                "PRAGMA table_info(inventory_movements)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(movementColumns).contains("movement_date", "movement_type", "quantity", "reason", "source", "batch_id");
    }

    @Test
    void expensesSupportOptionalBatchAssociation() {
        List<String> columns = jdbcTemplate.query(
                "PRAGMA table_info(expenses)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(columns).contains("batch_id");
    }

    @Test
    void salesSupportCustomerAndTypeSpecificReferences() {
        List<String> salesColumns = jdbcTemplate.query(
                "PRAGMA table_info(sales)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(salesColumns).contains("customer_id", "batch_id", "quantity", "unit", "unit_price_minor", "total_amount_minor", "reference_type", "reference_id");

        List<String> customerColumns = jdbcTemplate.query(
                "PRAGMA table_info(customers)",
                (rs, rowNum) -> rs.getString("name")
        );
        assertThat(customerColumns).contains("name", "phone", "notes");
    }

    @Test
    void sqlitePragmasAreConfigured() {
        assertThat(jdbcTemplate.queryForObject("PRAGMA foreign_keys", Integer.class)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("PRAGMA journal_mode", String.class))
                .isEqualToIgnoringCase("wal");
        assertThat(jdbcTemplate.queryForObject("PRAGMA synchronous", Integer.class)).isEqualTo(2);
    }

    @Test
    void foreignKeyAndCheckConstraintsAreEnforced() {
        jdbcTemplate.update(
                "INSERT INTO farms (id, name, timezone, currency, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), "Test Farm", "Africa/Lagos", "NGN", "ACTIVE", "2026-10-02T00:00:00Z", "2026-10-02T00:00:00Z"
        );

        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO houses (id, farm_id, name, code, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), "missing-farm", "House", "H1", "ACTIVE", "2026-10-02T00:00:00Z", "2026-10-02T00:00:00Z"
        )).isInstanceOf(Exception.class);

        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO batches (id, farm_id, house_id, code, batch_type, placement_date, initial_bird_count, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), "missing-farm", "missing-house", "L-2026-001", "LAYER", "2026-10-02", 0, "ACTIVE", "2026-10-02T00:00:00Z", "2026-10-02T00:00:00Z"
        )).isInstanceOf(Exception.class);
    }
}

