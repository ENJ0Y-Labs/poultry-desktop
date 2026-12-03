-- Add the read-only Farm Viewer role without rewriting any existing account identity.
-- MANAGER remains supported as a legacy reviewer role.
CREATE TABLE user_roles_v43 (
    user_id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('WORKER', 'ADMINISTRATOR', 'MANAGER', 'VIEWER')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT,
    is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (updated_by) REFERENCES users(id)
);

INSERT INTO user_roles_v43 (user_id, role, created_at, updated_at, updated_by, is_primary)
SELECT user_id, role, created_at, updated_at, updated_by, is_primary
FROM user_roles;

DROP INDEX IF EXISTS uq_user_roles_primary_admin;
DROP INDEX IF EXISTS idx_user_roles_role;
DROP TABLE user_roles;
ALTER TABLE user_roles_v43 RENAME TO user_roles;

CREATE INDEX idx_user_roles_role ON user_roles(role);
CREATE UNIQUE INDEX uq_user_roles_primary_admin
    ON user_roles(is_primary) WHERE is_primary = 1;

-- Legacy rows intentionally remain NULL and cannot be edited by Workers.
ALTER TABLE daily_records ADD COLUMN created_by TEXT
    REFERENCES users(id) ON DELETE RESTRICT;
CREATE INDEX idx_daily_records_created_by ON daily_records(created_by, record_date);
