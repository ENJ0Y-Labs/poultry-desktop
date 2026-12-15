package com.grantinofarms.poultry;

import com.grantinofarms.poultry.service.DashboardService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class FinancialDashboardRestartIntegrationTest {
    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 15);
    private static final Path CORRECTED_DATABASE = copyCorrectedDatabase();

    @Test
    void dashboardFinancialAndPopulationTotalsSurviveAFullSpringContextRestart() {
        assumeTrue(CORRECTED_DATABASE != null,
                "Set POMAS_REGRESSION_DATABASE or -Dpomas.regression.database to the corrected SQLite database.");

        Map<String, Object> beforeRestart;
        try (ConfigurableApplicationContext first = startApplication()) {
            beforeRestart = first.getBean(DashboardService.class).farm(AS_OF);
        }

        Map<String, Object> afterRestart;
        try (ConfigurableApplicationContext second = startApplication()) {
            afterRestart = second.getBean(DashboardService.class).farm(AS_OF);
        }

        for (String key : new String[]{
                "revenueMinor", "expensesMinor", "knownExpensesMinor", "expensesComplete",
                "profitMinor", "totalBirds", "layerBirds", "broilerBirds", "turkeyBirds", "mortality"
        }) {
            assertThat(afterRestart.get(key)).as("dashboard field %s after restart", key)
                    .isEqualTo(beforeRestart.get(key));
        }
    }

    private ConfigurableApplicationContext startApplication() {
        return new SpringApplicationBuilder(PoultryApplication.class)
                .web(WebApplicationType.NONE)
                .properties(
                        "poultry.database-path=" + CORRECTED_DATABASE,
                        "poultry.auth-required=false",
                        "spring.main.banner-mode=off"
                )
                .run();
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
            Path copy = Files.createTempFile("pomas-dashboard-restart-", ".db");
            Files.copy(source, copy, StandardCopyOption.REPLACE_EXISTING);
            copy.toFile().deleteOnExit();
            return copy;
        } catch (IOException error) {
            throw new ExceptionInInitializerError(error);
        }
    }
}
