ALTER TABLE user_roles
    ADD COLUMN is_primary INTEGER NOT NULL DEFAULT 0
    CHECK (is_primary IN (0, 1));

-- Preserve the original first administrator as the Main Administrator.
UPDATE user_roles
SET is_primary = 1
WHERE user_id = (
    SELECT user_id
    FROM user_roles
    ORDER BY created_at ASC, user_id ASC
    LIMIT 1
);

CREATE UNIQUE INDEX uq_user_roles_primary_admin
    ON user_roles(is_primary)
    WHERE is_primary = 1;

CREATE TABLE administrator_security_credentials (
    user_id TEXT PRIMARY KEY,
    pin_hash TEXT NOT NULL CHECK (length(pin_hash) > 0),
    failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
    window_started_at TEXT NOT NULL,
    locked_until TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
