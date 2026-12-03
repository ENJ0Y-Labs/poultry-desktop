ALTER TABLE expenses ADD COLUMN supplier_id TEXT REFERENCES suppliers(id);
ALTER TABLE inventory_movements ADD COLUMN supplier_id TEXT REFERENCES suppliers(id);
ALTER TABLE inventory_movements ADD COLUMN total_cost_minor INTEGER CHECK (total_cost_minor IS NULL OR total_cost_minor > 0);
CREATE INDEX idx_expenses_supplier ON expenses(supplier_id);
CREATE INDEX idx_inventory_movements_supplier ON inventory_movements(supplier_id);
