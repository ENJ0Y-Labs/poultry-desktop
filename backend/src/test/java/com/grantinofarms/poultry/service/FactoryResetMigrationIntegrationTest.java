package com.grantinofarms.poultry.service;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class FactoryResetMigrationIntegrationTest {
    @Test
    void resetClearsTheCompleteMigratedSchemaWithoutBreakingItsForeignKeyGraph(@org.junit.jupiter.api.io.TempDir Path directory) throws Exception {
        Path database = directory.resolve("factory-reset.db");
        SingleConnectionDataSource dataSource =
                new SingleConnectionDataSource("jdbc:sqlite:" + database, true);
        try {
            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            jdbc.execute("PRAGMA foreign_keys = ON");
            Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").load().migrate();

            PasswordHasher passwords = new PasswordHasher();
            String now = Instant.now().toString();
            String passwordHash = passwords.hash("correct-password");
            String pinHash = passwords.hash("123456");
            jdbc.update("""
                    INSERT INTO users
                        (id, username, email, password_hash, full_name, role, status, created_at, updated_at)
                    VALUES ('main-admin', 'main-admin', 'admin@example.test', ?, 'Main Admin',
                            'OWNER', 'ACTIVE', ?, ?)
                    """, passwordHash, now, now);
            jdbc.update("""
                    INSERT INTO user_roles (user_id, role, created_at, updated_at, updated_by, is_primary)
                    VALUES ('main-admin', 'ADMINISTRATOR', ?, ?, NULL, 1)
                    """, now, now);
            jdbc.update("""
                    INSERT INTO administrator_security_credentials
                        (user_id, pin_hash, failed_attempts, window_started_at, locked_until, created_at, updated_at)
                    VALUES ('main-admin', ?, 0, ?, NULL, ?, ?)
                    """, pinHash, now, now, now);
            jdbc.update("""
                    INSERT INTO farms (id, name, location, timezone, currency, status, created_at, updated_at)
                    VALUES ('farm-1', 'Disposable Farm', NULL, 'Africa/Lagos', 'NGN', 'ACTIVE', ?, ?)
                    """, now, now);

            int triggerCountBefore = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'trigger'", Integer.class);
            assertTrue(triggerCountBefore > 0);

            BackupService backups = mock(BackupService.class);
            when(backups.create(null)).thenReturn(Map.of(
                    "path", "validated-test-backup.db", "filename", "validated-test-backup.db",
                    "schemaVersion", "39", "sizeBytes", 1024L, "valid", true));
            when(backups.validate(anyString())).thenReturn(Map.of("valid", true, "schemaVersion", "39"));

            FactoryResetService service = new FactoryResetService(
                    jdbc, passwords, backups, new DataSourceTransactionManager(dataSource));
            CurrentUserContext.set("main-admin", "ADMINISTRATOR", "test-session");
            try {
                Map<String, Object> result = service.reset(
                        "correct-password", "123456", "RESET POMAS");
                assertEquals(true, result.get("reset"));
            } finally {
                CurrentUserContext.clear();
            }

            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM user_roles", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM farms", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM administrator_security_credentials", Integer.class));
            assertTrue(jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1", Integer.class) >= 39);
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM app_metadata", Integer.class));
            assertEquals(triggerCountBefore, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'trigger'", Integer.class));
            assertTrue(jdbc.queryForList("PRAGMA foreign_key_check").isEmpty());
            verify(backups).create(null);
            verify(backups).validate("validated-test-backup.db");
        } finally {
            dataSource.destroy();
            Files.deleteIfExists(database);
        }
    }
}
