package com.grantinofarms.poultry;

import com.grantinofarms.poultry.dto.AuthSetupRequest;
import com.grantinofarms.poultry.dto.FarmCreateRequest;
import com.grantinofarms.poultry.dto.LoginRequest;
import com.grantinofarms.poultry.repository.UserRepository;
import com.grantinofarms.poultry.service.AuthService;
import com.grantinofarms.poultry.service.FarmService;
import com.grantinofarms.poultry.service.PasswordHasher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockCookie;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Issue #345: the LAN worker reporting portal. Verifies, at the real Spring MVC boundary with
 * authentication required, that a Worker can use only the reporting workflow and that the report
 * types offered to a signed-in user come from the backend and are enforced by it.
 * Uses an isolated in-memory database; never point this at a real farm database.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:file:worker-portal-boundary-test?mode=memory&cache=shared",
        "poultry.database-path=:memory:",
        "poultry.auth-required=true"
})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class WorkerPortalBoundaryIntegrationTest {
    private static final List<String> EXPECTED_TYPES = List.of(
            "DAILY_OPERATIONS", "MORTALITY", "CULLING", "HEALTH_RECORD", "DRUG_TREATMENT",
            "VACCINATION", "EGG_COLLECTION", "WEIGHT_RECORD", "FEED_USAGE", "EXPENSE",
            "BIRD_SALE", "EGG_SALE");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired PasswordHasher passwords;
    @Autowired FarmService farms;

    private MockCookie workerCookie;
    private MockCookie managerCookie;
    private MockCookie viewerCookie;

    @BeforeEach
    void setUp() {
        auth.setup(new AuthSetupRequest("portal-admin@example.test", "Admin-password-123!", "Portal Admin"));
        String now = Instant.now().toString();
        users.insertWithRole(UUID.randomUUID().toString(), "portal-worker", "portal-worker@example.test",
                passwords.hash("Worker-password-123!"), "Portal Worker", "WORKER", now, null);
        users.insertWithRole(UUID.randomUUID().toString(), "portal-manager", "portal-manager@example.test",
                passwords.hash("Manager-password-123!"), "Portal Manager", "MANAGER", now, null);
        users.insertWithRole(UUID.randomUUID().toString(), "portal-viewer", "portal-viewer@example.test",
                passwords.hash("Viewer-password-123!"), "Portal Viewer", "VIEWER", now, null);
        workerCookie = cookieFor("portal-worker", "Worker-password-123!", "worker-client");
        managerCookie = cookieFor("portal-manager", "Manager-password-123!", "manager-client");
        viewerCookie = cookieFor("portal-viewer", "Viewer-password-123!", "viewer-client");
        farms.create(new FarmCreateRequest("Portal Farm", "Port Harcourt", "Africa/Lagos", "NGN"));
    }

    @Test
    void offersEveryRoleItsReportTypesFromTheBackend() throws Exception {
        for (MockCookie cookie : List.of(workerCookie, managerCookie)) {
            var result = mvc.perform(get("/api/v1/submissions/references").cookie(cookie))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.reportTypes.length()").value(EXPECTED_TYPES.size()))
                    .andReturn();
            String body = result.getResponse().getContentAsString();
            for (String type : EXPECTED_TYPES) assertThat(body).contains("\"" + type + "\"");
        }
        mvc.perform(get("/api/v1/submissions/references"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void workerDailyRecordRouteIsReachableButDeleteIsRejectedAtTheRequestBoundary() throws Exception {
        mvc.perform(get("/api/v1/batches/missing-batch/daily-records").cookie(workerCookie))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/batches/missing-batch/daily-records")
                        .cookie(workerCookie)
                        .header("X-Requested-With", "XMLHttpRequest"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("ROLE_FORBIDDEN"));
    }

    @Test
    void viewerCanReadFarmDashboardsAndReportsButCannotMutateOrAdminister() throws Exception {
        mvc.perform(get("/api/v1/dashboard").cookie(viewerCookie))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/reports/farm").cookie(viewerCookie))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/settings/application").cookie(viewerCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("ROLE_FORBIDDEN"));
        mvc.perform(get("/api/v1/admin/users").cookie(viewerCookie))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/submissions")
                        .cookie(viewerCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Idempotency-Key", "viewer-mutation-001")
                        .contentType("application/json")
                        .content("""
                                {"reportType":"DAILY_OPERATIONS","title":"Forbidden","payload":{}}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsReportTypesTheBackendDoesNotOffer() throws Exception {
        mvc.perform(post("/api/v1/submissions")
                        .cookie(workerCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Idempotency-Key", "worker-unknown-type-001")
                        .contentType("application/json")
                        .content("""
                                {"reportType":"MADE_UP_TYPE","title":"Not a real report","payload":{"quantity":1}}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REPORT_TYPE"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM report_submissions", Integer.class)).isZero();
    }

    @Test
    void forbidsWorkersFromEveryDesktopManagementRoute() throws Exception {
        List<MockHttpServletRequestBuilder> forbidden = List.of(
                get("/api/v1/farm"),
                get("/api/v1/farm/houses"),
                get("/api/v1/houses"),
                get("/api/v1/batches"),
                get("/api/v1/feed/types"),
                get("/api/v1/inventory/items"),
                get("/api/v1/suppliers"),
                get("/api/v1/customers"),
                get("/api/v1/sales"),
                get("/api/v1/expenses"),
                get("/api/v1/expense-categories"),
                get("/api/v1/pricing/settings"),
                get("/api/v1/reports/farm"),
                get("/api/v1/attention"),
                get("/api/v1/audit"),
                get("/api/v1/settings"),
                get("/api/v1/backup"),
                get("/api/v1/imports"),
                get("/api/v1/admin/users"),
                get("/api/v1/review/queue"),
                get("/api/v1/review/reporting/schedules"),
                post("/api/v1/batches").contentType("application/json").content("{}"),
                post("/api/v1/expenses").contentType("application/json").content("{}"),
                post("/api/v1/sales").contentType("application/json").content("{}"),
                put("/api/v1/settings").contentType("application/json").content("{}"),
                delete("/api/v1/batches/not-a-real-batch"),
                post("/api/v1/review/submissions/not-a-real-submission/merge")
                        .contentType("application/json").content("{}"));
        for (MockHttpServletRequestBuilder request : forbidden) {
            mvc.perform(request.cookie(workerCookie).header("X-Requested-With", "XMLHttpRequest"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error.code").value("ROLE_FORBIDDEN"));
        }
        // The same worker session can still reach the reporting workflow.
        mvc.perform(get("/api/v1/submissions").cookie(workerCookie)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").cookie(workerCookie)).andExpect(status().isOk());
    }

    @Test
    void workersOnlyListTheirOwnSubmissions() throws Exception {
        String workerBody = """
                {"reportType":"MORTALITY","title":"Worker report","payload":{"quantity":1}}
                """;
        mvc.perform(post("/api/v1/submissions")
                        .cookie(workerCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Idempotency-Key", "worker-own-report-001")
                        .contentType("application/json")
                        .content(workerBody))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/submissions")
                        .cookie(managerCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Idempotency-Key", "manager-own-report-001")
                        .contentType("application/json")
                        .content("""
                                {"reportType":"MORTALITY","title":"Manager report","payload":{"quantity":2}}
                                """))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/submissions").cookie(workerCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].title").value("Worker report"));
    }

    private MockCookie cookieFor(String identifier, String password, String clientAddress) {
        AuthService.Session session = auth.login(new LoginRequest(identifier, password), clientAddress);
        MockCookie cookie = new MockCookie(AuthService.COOKIE, session.token());
        cookie.setHttpOnly(true);
        cookie.setSecure(true);
        cookie.setPath("/");
        return cookie;
    }
}
