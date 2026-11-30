package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class FactoryResetService {
    private static final Pattern PIN_PATTERN = Pattern.compile("[0-9]{6}");
    private static final String CONFIRMATION = "RESET POMAS";
    private static final int MAX_FAILURES = 5;
    private static final long WINDOW_MINUTES = 15;

    private final JdbcTemplate jdbc;
    private final PasswordHasher passwords;
    private final BackupService backups;
    private final TransactionTemplate transaction;

    public FactoryResetService(JdbcTemplate jdbc, PasswordHasher passwords,
                               BackupService backups, PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.backups = backups;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    public Map<String, Object> status() {
        String userId = RoleAuthorization.requireAuthenticated();
        boolean primary = isPrimaryAdministrator(userId);
        boolean configured = primary && credentialExists(userId);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("isMainAdministrator", primary);
        result.put("pinConfigured", configured);
        result.put("resetAvailable", primary && configured);
        return result;
    }

    public Map<String, Object> enrollPin(String password, String pin) {
        String userId = requireMainAdministrator();
        ensureNotLocked(userId);
        if (credentialExists(userId)) {
            throw new ApiException(HttpStatus.CONFLICT, "ADMIN_PIN_ALREADY_CONFIGURED",
                    "The Main Administrator security PIN has already been enrolled.");
        }
        validatePassword(password);
        validatePin(pin);
        Map<String, Object> account = account(userId);
        if (!passwords.matches(password, String.valueOf(account.get("password_hash")))) {
            recordFailure(userId);
            throw invalidCredentials();
        }
        String now = Instant.now().toString();
        jdbc.update("""
                INSERT INTO administrator_security_credentials
                    (user_id, pin_hash, failed_attempts, window_started_at, locked_until, created_at, updated_at)
                VALUES (?, ?, 0, ?, NULL, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    pin_hash = excluded.pin_hash,
                    failed_attempts = 0,
                    window_started_at = excluded.window_started_at,
                    locked_until = NULL,
                    updated_at = excluded.updated_at
                """, userId, passwords.hash(pin), now, now, now);
        return Map.of("pinConfigured", true);
    }

    public Map<String, Object> reset(String password, String pin, String confirmation) {
        String userId = requireMainAdministrator();
        ensureNotLocked(userId);
        if (!CONFIRMATION.equals(confirmation)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "RESET_CONFIRMATION_MISMATCH",
                    "Type RESET POMAS exactly to confirm the factory reset.");
        }
        validatePassword(password);
        validatePin(pin);
        Map<String, Object> account = account(userId);
        Map<String, Object> credential = credential(userId);
        if (credential == null) {
            throw new ApiException(HttpStatus.CONFLICT, "ADMIN_PIN_REQUIRED",
                    "Set up the Main Administrator security PIN before resetting Pomas.");
        }
        boolean passwordMatches = passwords.matches(password, String.valueOf(account.get("password_hash")));
        boolean pinMatches = passwords.matches(pin, String.valueOf(credential.get("pin_hash")));
        if (!passwordMatches || !pinMatches) {
            recordFailure(userId);
            throw invalidCredentials();
        }
        clearFailures(userId);

        // VACUUM INTO cannot run inside a SQLite transaction. Create and validate
        // the recovery point first; the destructive transaction starts only after it succeeds.
        Map<String, Object> backup = backups.create(null);
        if (!Boolean.TRUE.equals(backup.get("valid"))) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "RESET_BACKUP_FAILED",
                    "A validated backup could not be created. No data was reset.");
        }
        Map<String, Object> validation = backups.validate(String.valueOf(backup.get("path")));
        if (!Boolean.TRUE.equals(validation.get("valid"))) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "RESET_BACKUP_FAILED",
                    "The recovery backup failed validation. No data was reset.");
        }

        transaction.executeWithoutResult(ignored -> clearApplicationData());
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("reset", true);
        result.put("setupRequired", true);
        Map<String, Object> backupSummary = new LinkedHashMap<>();
        backupSummary.put("filename", backup.get("filename"));
        backupSummary.put("schemaVersion", backup.get("schemaVersion"));
        backupSummary.put("sizeBytes", backup.get("sizeBytes"));
        backupSummary.put("valid", true);
        result.put("backup", backupSummary);
        return result;
    }

    private void clearApplicationData() {
        jdbc.execute("PRAGMA defer_foreign_keys = ON");
        List<Map<String, Object>> triggers = jdbc.queryForList("""
                SELECT name, sql FROM sqlite_master
                WHERE type = 'trigger' AND sql IS NOT NULL
                """);
        for (Map<String, Object> trigger : triggers) {
            jdbc.execute("DROP TRIGGER " + quoteIdentifier(String.valueOf(trigger.get("name"))));
        }

        List<String> tables = jdbc.query("""
                SELECT name FROM sqlite_master
                WHERE type = 'table'
                  AND name NOT LIKE 'sqlite_%'
                  AND name NOT IN ('flyway_schema_history', 'app_metadata')
                ORDER BY name
                """, (rs, row) -> rs.getString(1));
        for (String table : childFirstDeletionOrder(tables)) {
            jdbc.execute("DELETE FROM " + quoteIdentifier(table));
        }

        List<Map<String, Object>> violations = jdbc.queryForList("PRAGMA foreign_key_check");
        if (!violations.isEmpty()) {
            throw new IllegalStateException("Factory reset left foreign-key violations.");
        }
        for (Map<String, Object> trigger : triggers) {
            jdbc.execute(String.valueOf(trigger.get("sql")));
        }
    }

    private List<String> childFirstDeletionOrder(List<String> tables) {
        Set<String> applicationTables = new HashSet<>(tables);
        Map<String, List<String>> childrenByParent = new HashMap<>();
        for (String child : tables) {
            List<String> parents = jdbc.query(
                    "PRAGMA foreign_key_list(" + quoteIdentifier(child) + ")",
                    (rs, row) -> rs.getString("table"));
            for (String parent : parents) {
                if (applicationTables.contains(parent)) {
                    childrenByParent.computeIfAbsent(parent, ignored -> new ArrayList<>()).add(child);
                }
            }
        }

        List<String> order = new ArrayList<>();
        Set<String> visited = new HashSet<>();
        Set<String> visiting = new HashSet<>();
        for (String table : tables) {
            appendChildrenFirst(table, childrenByParent, visited, visiting, order);
        }
        return order;
    }

    private void appendChildrenFirst(String table, Map<String, List<String>> childrenByParent,
                                     Set<String> visited, Set<String> visiting, List<String> order) {
        if (visited.contains(table)) return;
        if (!visiting.add(table)) {
            throw new IllegalStateException("Factory reset cannot safely clear cyclic foreign-key dependencies.");
        }
        for (String child : childrenByParent.getOrDefault(table, List.of())) {
            appendChildrenFirst(child, childrenByParent, visited, visiting, order);
        }
        visiting.remove(table);
        visited.add(table);
        order.add(table);
    }

    private String quoteIdentifier(String value) {
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    private String requireMainAdministrator() {
        RoleAuthorization.requireAdministrator();
        String userId = CurrentUserContext.get();
        if (!isPrimaryAdministrator(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MAIN_ADMINISTRATOR_REQUIRED",
                    "Only the Main Administrator can perform a factory reset.");
        }
        return userId;
    }

    private boolean isPrimaryAdministrator(String userId) {
        if (userId == null || userId.isBlank()) return false;
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role = 'ADMINISTRATOR' AND is_primary = 1
                """, Integer.class, userId);
        return count != null && count == 1;
    }

    private Map<String, Object> account(String userId) {
        try {
            return jdbc.queryForMap("""
                    SELECT u.password_hash, u.status, r.role, r.is_primary
                    FROM users u JOIN user_roles r ON r.user_id = u.id
                    WHERE u.id = ?
                    """, userId);
        } catch (org.springframework.dao.EmptyResultDataAccessException exception) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "The administrator account is no longer available.");
        }
    }

    private boolean credentialExists(String userId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM administrator_security_credentials WHERE user_id = ? AND pin_hash <> 'PENDING_ENROLLMENT'",
                Integer.class, userId);
        return count != null && count > 0;
    }

    private Map<String, Object> credential(String userId) {
        try {
            return jdbc.queryForMap(
                    "SELECT pin_hash, failed_attempts, window_started_at, locked_until FROM administrator_security_credentials WHERE user_id = ?",
                    userId);
        } catch (org.springframework.dao.EmptyResultDataAccessException exception) {
            return null;
        }
    }

    private void ensureNotLocked(String userId) {
        Map<String, Object> value = credential(userId);
        if (value == null) return;
        Object lockedUntil = value.get("locked_until");
        if (lockedUntil != null && Instant.parse(String.valueOf(lockedUntil)).isAfter(Instant.now())) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "FACTORY_RESET_RATE_LIMITED",
                    "Too many failed security checks. Wait 15 minutes before trying again.");
        }
    }

    private void recordFailure(String userId) {
        String now = Instant.now().toString();
        Map<String, Object> current = credential(userId);
        if (current == null) {
            jdbc.update("""
                    INSERT INTO administrator_security_credentials
                        (user_id, pin_hash, failed_attempts, window_started_at, locked_until, created_at, updated_at)
                    VALUES (?, ?, 1, ?, NULL, ?, ?)
                    """, userId, "PENDING_ENROLLMENT", now, now, now);
            return;
        }
        Instant windowStart = Instant.parse(String.valueOf(current.get("window_started_at")));
        int failures = windowStart.plus(WINDOW_MINUTES, ChronoUnit.MINUTES).isBefore(Instant.now())
                ? 1 : ((Number) current.get("failed_attempts")).intValue() + 1;
        String lockedUntil = failures >= MAX_FAILURES
                ? Instant.now().plus(WINDOW_MINUTES, ChronoUnit.MINUTES).toString() : null;
        jdbc.update("""
                UPDATE administrator_security_credentials
                SET failed_attempts = ?, window_started_at = ?, locked_until = ?, updated_at = ?
                WHERE user_id = ?
                """, failures, failures == 1 ? now : current.get("window_started_at"),
                lockedUntil, now, userId);
    }

    private void clearFailures(String userId) {
        String now = Instant.now().toString();
        jdbc.update("""
                UPDATE administrator_security_credentials
                SET failed_attempts = 0, window_started_at = ?, locked_until = NULL, updated_at = ?
                WHERE user_id = ?
                """, now, now, userId);
    }

    private void validatePassword(String password) {
        if (password == null || password.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORD_REQUIRED", "Enter your account password.");
        }
    }

    private void validatePin(String pin) {
        if (pin == null || !PIN_PATTERN.matcher(pin).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ADMIN_PIN", "The security PIN must contain exactly 6 digits.");
        }
    }

    private ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_RESET_CREDENTIALS",
                "The password or security PIN is incorrect.");
    }
}
