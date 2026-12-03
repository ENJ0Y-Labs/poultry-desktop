CREATE TABLE supplier_phone_numbers (
    id TEXT PRIMARY KEY,
    supplier_id TEXT NOT NULL,
    phone_number TEXT NOT NULL CHECK (length(trim(phone_number)) > 0 AND length(phone_number) <= 40),
    position INTEGER NOT NULL CHECK (position >= 0),
    created_at TEXT NOT NULL,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
    UNIQUE (supplier_id, position),
    UNIQUE (supplier_id, phone_number)
);

CREATE INDEX idx_supplier_phone_numbers_supplier_position
    ON supplier_phone_numbers(supplier_id, position);

INSERT INTO supplier_phone_numbers (id, supplier_id, phone_number, position, created_at)
SELECT lower(hex(randomblob(16))), id, trim(phone), 0, datetime('now')
FROM suppliers
WHERE phone IS NOT NULL AND length(trim(phone)) > 0;
