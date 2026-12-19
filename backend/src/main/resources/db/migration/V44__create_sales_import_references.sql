CREATE TABLE sales_import_references (
    farm_id TEXT NOT NULL,
    external_reference TEXT NOT NULL CHECK(length(trim(external_reference)) BETWEEN 1 AND 150),
    fingerprint TEXT NOT NULL CHECK(length(fingerprint) = 64),
    sale_id TEXT NOT NULL UNIQUE,
    imported_at TEXT NOT NULL,
    PRIMARY KEY (farm_id, external_reference),
    FOREIGN KEY (farm_id) REFERENCES farms(id),
    FOREIGN KEY (sale_id) REFERENCES sales(id)
);

CREATE INDEX idx_sales_import_references_sale ON sales_import_references(sale_id);
