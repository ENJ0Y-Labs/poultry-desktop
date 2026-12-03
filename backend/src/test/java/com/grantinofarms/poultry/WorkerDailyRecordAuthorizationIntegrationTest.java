package com.grantinofarms.poultry;

import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.UserRepository;
import com.grantinofarms.poultry.service.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:file:worker-daily-record-rbac-test?mode=memory&cache=shared",
        "poultry.auth-required=true"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class WorkerDailyRecordAuthorizationIntegrationTest {
    @Autowired FarmService farms;
    @Autowired HouseService houses;
    @Autowired BatchService batches;
    @Autowired DailyOperationsService daily;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;

    private String batchId;
    private String workerA;
    private String workerB;
    private String administrator;

    @BeforeEach
    void setUp() {
        CurrentUserContext.clear();
        farms.create(new FarmCreateRequest("Grantino Farms", "Port Harcourt", "Africa/Lagos", "NGN"));
        var house = houses.create(new HouseCreateRequest("Layer House", "LH1", null));
        var batch = batches.create(new BatchCreateRequest(
                "LAYER", LocalDate.of(2026, 1, 1), house.id(), 100, null, 1_000_000L));
        batchId = batch.id();
        workerA = createUser("worker-a", "WORKER");
        workerB = createUser("worker-b", "WORKER");
        administrator = createUser("farm-admin", "ADMINISTRATOR");
    }

    @AfterEach
    void clearAuthenticatedContext() {
        CurrentUserContext.clear();
    }

    @Test
    void workerCanCreateAndEditOwnCurrentDayRecordButNotAnotherWorkersRecordOrHistory() {
        LocalDate today = WorkerDayPolicy.today(Clock.systemUTC());
        CurrentUserContext.set(workerA, "WORKER");
        var created = daily.create(batchId, new DailyRecordRequest(today, "Worker A notes", null));
        var updated = daily.create(batchId, new DailyRecordRequest(today, "Updated by Worker A", null));
        assertThat(updated.id()).isEqualTo(created.id());
        assertThat(updated.notes()).isEqualTo("Updated by Worker A");
        assertThatThrownBy(() -> daily.create(batchId,
                new DailyRecordRequest(today.minusDays(1), "Backdated entry", null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Workers can only create or edit records for the current Africa/Lagos farm day.");
        assertThat(daily.list(batchId, today.minusDays(30), today.plusDays(1)))
                .extracting(DailyRecordResponse::date).containsExactly(today);

        CurrentUserContext.clear();
        CurrentUserContext.set(workerB, "WORKER");
        assertThatThrownBy(() -> daily.create(batchId,
                new DailyRecordRequest(today, "Worker B takeover", null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Workers can only edit daily records they created.");
        assertThatThrownBy(() -> daily.get(batchId, today.minusDays(1)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Workers can only view records for the current Africa/Lagos farm day.");
    }

    @Test
    void workerOwnershipSurvivesSessionContextRecreationAndAdministratorCanCorrectHistoryWithAudit() {
        LocalDate today = WorkerDayPolicy.today(Clock.systemUTC());
        CurrentUserContext.set(workerA, "WORKER");
        var own = daily.create(batchId, new DailyRecordRequest(today, "Before reconnect", null));
        CurrentUserContext.clear();

        // A newly authenticated request rebuilds the ThreadLocal from the persisted session/user.
        CurrentUserContext.set(workerA, "WORKER");
        var afterReconnect = daily.create(batchId, new DailyRecordRequest(today, "After reconnect", null));
        assertThat(afterReconnect.id()).isEqualTo(own.id());
        CurrentUserContext.clear();

        LocalDate historicalDate = today.minusDays(1);
        CurrentUserContext.set(administrator, "ADMINISTRATOR");
        daily.create(batchId, new DailyRecordRequest(historicalDate, "Historical original", null));
        daily.create(batchId, new DailyRecordRequest(historicalDate, "Administrator correction", null));
        var audit = jdbc.queryForMap("""
                SELECT user_id, before_json, after_json
                FROM audit_logs
                WHERE entity_type = 'DAILY_RECORD' AND entity_id = ?
                  AND action = 'UPDATE'
                ORDER BY occurred_at DESC LIMIT 1
                """, jdbc.queryForObject("SELECT id FROM daily_records WHERE batch_id=? AND record_date=?",
                String.class, batchId, historicalDate.toString()));
        assertThat(audit.get("user_id")).isEqualTo(administrator);
        assertThat(String.valueOf(audit.get("before_json"))).contains("Historical original");
        assertThat(String.valueOf(audit.get("after_json"))).contains("Administrator correction");
    }

    private String createUser(String username, String role) {
        String id = UUID.randomUUID().toString();
        users.insertWithRole(id, username, username + "@example.test", "test-password-hash",
                username, role, Instant.now().toString(), null);
        return id;
    }
}
