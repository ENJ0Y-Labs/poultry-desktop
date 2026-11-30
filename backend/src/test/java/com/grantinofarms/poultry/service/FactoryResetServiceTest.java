package com.grantinofarms.poultry.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class FactoryResetServiceTest {
    private SingleConnectionDataSource dataSource;
    private JdbcTemplate jdbc;
    private PasswordHasher passwords;
    private BackupService backups;
    private FactoryResetService service;

    @BeforeEach
    void setUp() {
        dataSource = new SingleConnectionDataSource("jdbc:sqlite::memory:", true);
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("PRAGMA foreign_keys = ON");
        jdbc.execute("CREATE TABLE users (id TEXT PRIMARY KEY, password_hash TEXT NOT NULL, status TEXT NOT NULL)");
        jdbc.execute("CREATE TABLE user_roles (user_id TEXT PRIMARY KEY REFERENCES users(id), role TEXT NOT NULL, is_primary INTEGER NOT NULL)");
        jdbc.execute("CREATE TABLE administrator_security_credentials (user_id TEXT PRIMARY KEY REFERENCES users(id), pin_hash TEXT NOT NULL, failed_attempts INTEGER NOT NULL, window_started_at TEXT NOT NULL, locked_until TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        jdbc.execute("CREATE TABLE farms (id TEXT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE houses (id TEXT PRIMARY KEY, farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT)");
        jdbc.execute("CREATE TABLE user_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT)");
        jdbc.execute("CREATE TABLE audit_events (id TEXT PRIMARY KEY)");
        jdbc.execute("CREATE TRIGGER audit_events_no_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT, 'append only'); END");
        jdbc.execute("CREATE TABLE flyway_schema_history (version TEXT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)");

        passwords = new PasswordHasher();
        String now = java.time.Instant.now().toString();
        jdbc.update("INSERT INTO users VALUES ('admin-1', ?, 'ACTIVE')", passwords.hash("correct-password"));
        jdbc.update("INSERT INTO user_roles VALUES ('admin-1', 'ADMINISTRATOR', 1)");
        jdbc.update("INSERT INTO administrator_security_credentials VALUES ('admin-1', ?, 0, ?, NULL, ?, ?)",
                passwords.hash("123456"), now, now, now);
        jdbc.update("INSERT INTO farms VALUES ('farm-1')");
        jdbc.update("INSERT INTO houses VALUES ('house-1', 'farm-1')");
        jdbc.update("INSERT INTO user_sessions VALUES ('session-1', 'admin-1')");
        jdbc.update("INSERT INTO audit_events VALUES ('audit-1')");
        jdbc.update("INSERT INTO flyway_schema_history VALUES ('39')");
        jdbc.update("INSERT INTO app_metadata VALUES ('product', 'Pomas')");

        backups = mock(BackupService.class);
        when(backups.create(null)).thenReturn(Map.of("path", "validated-test-backup.db", "valid", true));
        when(backups.validate(anyString())).thenReturn(Map.of("valid", true, "schemaVersion", 39));
        service = new FactoryResetService(jdbc, passwords, backups, new DataSourceTransactionManager(dataSource));
        CurrentUserContext.set("admin-1", "ADMINISTRATOR", "test-session-hash");
    }

    @AfterEach
    void tearDown() throws Exception {
        CurrentUserContext.clear();
        if (dataSource != null) dataSource.destroy();
    }

    @Test
    void resetCreatesValidatedBackupClearsApplicationDataAndPreservesSchemaAndTriggers() {
        Map<String, Object> result = service.reset("correct-password", "123456", "RESET POMAS");

        assertEquals(true, result.get("reset"));
        assertEquals(true, result.get("setupRequired"));
        assertEquals(0, count("users"));
        assertEquals(0, count("farms"));
        assertEquals(0, count("houses"));
        assertEquals(0, count("user_sessions"));
        assertEquals(0, count("audit_events"));
        assertEquals(0, count("administrator_security_credentials"));
        assertEquals(1, count("flyway_schema_history"));
        assertEquals(1, count("app_metadata"));
        assertEquals(1, count("sqlite_master", "trigger", "audit_events_no_delete"));
        verify(backups).create(null);
        verify(backups).validate("validated-test-backup.db");
    }

    @Test
    void backupFailureLeavesEveryApplicationRecordUntouched() {
        when(backups.create(null)).thenReturn(Map.of("path", "bad-backup.db", "valid", false));

        assertThrows(RuntimeException.class,
                () -> service.reset("correct-password", "123456", "RESET POMAS"));

        assertEquals(1, count("users"));
        assertEquals(1, count("farms"));
        assertEquals(1, count("houses"));
        assertEquals(1, count("audit_events"));
        verify(backups, never()).validate(anyString());
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }

    private int count(String table, String type, String name) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE type = ? AND name = ?",
                Integer.class, type, name);
    }
}
