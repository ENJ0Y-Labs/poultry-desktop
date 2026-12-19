-- External feed sales are commercial stock movements, not internal batch usage.
CREATE TABLE feed_sales (
    id TEXT PRIMARY KEY,
    farm_id TEXT NOT NULL,
    feed_type_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    sale_date TEXT NOT NULL,
    quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
    unit TEXT NOT NULL CHECK (length(trim(unit)) > 0),
    unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor > 0),
    total_amount_minor INTEGER NOT NULL CHECK (total_amount_minor > 0),
    cost_minor INTEGER CHECK (cost_minor IS NULL OR cost_minor >= 0),
    known_cost_minor INTEGER NOT NULL CHECK (known_cost_minor >= 0),
    unpriced_quantity_milli INTEGER NOT NULL DEFAULT 0 CHECK (unpriced_quantity_milli >= 0),
    idempotency_key TEXT NOT NULL CHECK (length(trim(idempotency_key)) > 0),
    created_at TEXT NOT NULL,
    FOREIGN KEY (farm_id) REFERENCES farms(id),
    FOREIGN KEY (feed_type_id) REFERENCES feed_types(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    CHECK (unpriced_quantity_milli <= quantity_milli),
    CHECK (
        (unpriced_quantity_milli = 0 AND cost_minor = known_cost_minor)
        OR (unpriced_quantity_milli > 0 AND cost_minor IS NULL)
    )
);
CREATE UNIQUE INDEX idx_feed_sales_idempotency ON feed_sales(farm_id, idempotency_key);
CREATE INDEX idx_feed_sales_farm_date ON feed_sales(farm_id, sale_date, created_at);
CREATE INDEX idx_feed_sales_type_date ON feed_sales(feed_type_id, sale_date, created_at);

CREATE TABLE feed_sale_allocations (
    id TEXT PRIMARY KEY,
    feed_sale_id TEXT NOT NULL,
    lot_type TEXT NOT NULL CHECK (lot_type IN ('PURCHASE', 'OPENING')),
    lot_id TEXT NOT NULL,
    quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
    cost_minor INTEGER CHECK (cost_minor IS NULL OR cost_minor >= 0),
    FOREIGN KEY (feed_sale_id) REFERENCES feed_sales(id)
);
CREATE INDEX idx_feed_sale_allocations_sale ON feed_sale_allocations(feed_sale_id);

CREATE TRIGGER feed_sales_no_update BEFORE UPDATE ON feed_sales
BEGIN SELECT RAISE(ABORT, 'FEED_SALES_APPEND_ONLY'); END;
CREATE TRIGGER feed_sales_no_delete BEFORE DELETE ON feed_sales
BEGIN SELECT RAISE(ABORT, 'FEED_SALES_APPEND_ONLY'); END;
CREATE TRIGGER feed_sale_allocations_no_update BEFORE UPDATE ON feed_sale_allocations
BEGIN SELECT RAISE(ABORT, 'FEED_SALE_ALLOCATIONS_APPEND_ONLY'); END;
CREATE TRIGGER feed_sale_allocations_no_delete BEFORE DELETE ON feed_sale_allocations
BEGIN SELECT RAISE(ABORT, 'FEED_SALE_ALLOCATIONS_APPEND_ONLY'); END;

DROP TRIGGER IF EXISTS transaction_reversals_no_update;
DROP TRIGGER IF EXISTS transaction_reversals_no_delete;
CREATE TABLE transaction_reversals_new (
    id TEXT PRIMARY KEY,
    farm_id TEXT NOT NULL,
    batch_id TEXT,
    original_type TEXT NOT NULL CHECK (original_type IN (
        'BIRD_POPULATION_EVENT','BIRD_COST_EVENT','FEED_PURCHASE','FEED_USAGE',
        'EGG_COLLECTION','EGG_SALE','BIRD_SALE','EXPENSE','DRUG_RECORD',
        'WEIGHT_RECORD','FEED_SALE'
    )),
    original_id TEXT NOT NULL CHECK (length(trim(original_id)) > 0),
    operation_type TEXT NOT NULL CHECK (operation_type IN ('VOID','CORRECT')),
    replacement_type TEXT CHECK (replacement_type IS NULL OR replacement_type IN (
        'BIRD_POPULATION_EVENT','BIRD_COST_EVENT','FEED_PURCHASE','FEED_USAGE',
        'EGG_COLLECTION','EGG_SALE','BIRD_SALE','EXPENSE','DRUG_RECORD',
        'WEIGHT_RECORD','FEED_SALE'
    )),
    replacement_id TEXT,
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    actor_user_id TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    FOREIGN KEY (farm_id) REFERENCES farms(id),
    FOREIGN KEY (batch_id) REFERENCES batches(id),
    FOREIGN KEY (actor_user_id) REFERENCES users(id),
    CHECK (
        (operation_type='VOID' AND replacement_type IS NULL AND replacement_id IS NULL)
        OR (operation_type='CORRECT' AND replacement_type IS NOT NULL
            AND replacement_type=original_type AND length(trim(replacement_type)) > 0
            AND replacement_id IS NOT NULL AND length(trim(replacement_id)) > 0)
    ),
    UNIQUE (original_type, original_id)
);
INSERT INTO transaction_reversals_new (
    id,farm_id,batch_id,original_type,original_id,operation_type,
    replacement_type,replacement_id,reason,actor_user_id,occurred_at
)
SELECT id,farm_id,batch_id,original_type,original_id,operation_type,
       replacement_type,replacement_id,reason,actor_user_id,occurred_at
FROM transaction_reversals;
DROP TABLE transaction_reversals;
ALTER TABLE transaction_reversals_new RENAME TO transaction_reversals;
CREATE INDEX idx_transaction_reversals_farm_time ON transaction_reversals(farm_id, occurred_at);
CREATE INDEX idx_transaction_reversals_batch_time ON transaction_reversals(batch_id, occurred_at);
CREATE INDEX idx_transaction_reversals_replacement ON transaction_reversals(replacement_type, replacement_id);
CREATE TRIGGER transaction_reversals_no_update BEFORE UPDATE ON transaction_reversals
BEGIN SELECT RAISE(ABORT, 'TRANSACTION_REVERSALS_APPEND_ONLY'); END;
CREATE TRIGGER transaction_reversals_no_delete BEFORE DELETE ON transaction_reversals
BEGIN SELECT RAISE(ABORT, 'TRANSACTION_REVERSALS_APPEND_ONLY'); END;
