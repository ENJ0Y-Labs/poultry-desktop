-- Historical drug costs may be unknown. Preserve those records with cost_minor = 0,
-- but do not represent unknown costs as zero-value expenses.
ALTER TABLE drug_records RENAME TO drug_records_old;

CREATE TABLE drug_records (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    record_date TEXT NOT NULL,
    drug TEXT NOT NULL CHECK (length(trim(drug)) > 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    cost_minor INTEGER NOT NULL CHECK (cost_minor >= 0),
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    created_at TEXT NOT NULL,
    FOREIGN KEY (batch_id) REFERENCES batches(id)
);

INSERT INTO drug_records (id, batch_id, record_date, drug, quantity, cost_minor, reason, created_at)
SELECT id, batch_id, record_date, drug, quantity, cost_minor, reason, created_at
FROM drug_records_old;

DROP TABLE drug_records_old;

CREATE INDEX idx_drug_records_batch_date
    ON drug_records(batch_id, record_date, created_at);
