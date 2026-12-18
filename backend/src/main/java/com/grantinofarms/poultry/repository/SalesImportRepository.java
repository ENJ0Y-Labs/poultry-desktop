package com.grantinofarms.poultry.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SalesImportRepository {
    private final JdbcTemplate jdbc;

    public SalesImportRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public ImportReference find(String farmId, String externalReference) {
        return jdbc.query("""
                SELECT fingerprint, sale_id
                FROM sales_import_references
                WHERE farm_id = ? AND external_reference = ?
                """, rs -> rs.next()
                ? new ImportReference(rs.getString("fingerprint"), rs.getString("sale_id"))
                : null, farmId, externalReference);
    }

    public java.util.List<ImportHistoryEntry> findRecent(String farmId, int limit) {
        return jdbc.query("""
                SELECT sir.external_reference, sir.sale_id, sir.imported_at,
                       s.sale_date, s.sale_type, c.name AS customer_name, b.code AS batch_code,
                       s.quantity, s.unit, s.unit_price_minor, s.total_amount_minor
                FROM sales_import_references sir
                JOIN sales s ON s.id = sir.sale_id
                JOIN customers c ON c.id = s.customer_id
                JOIN batches b ON b.id = s.batch_id
                WHERE sir.farm_id = ?
                ORDER BY sir.imported_at DESC, sir.external_reference DESC
                LIMIT ?
                """, (rs, rowNum) -> new ImportHistoryEntry(
                rs.getString("external_reference"),
                rs.getString("sale_id"),
                rs.getString("imported_at"),
                java.time.LocalDate.parse(rs.getString("sale_date")),
                rs.getString("sale_type"),
                rs.getString("customer_name"),
                rs.getString("batch_code"),
                rs.getBigDecimal("quantity"),
                rs.getString("unit"),
                rs.getLong("unit_price_minor"),
                rs.getLong("total_amount_minor")
        ), farmId, limit);
    }

    public void insert(String farmId, String externalReference, String fingerprint,
                       String saleId, String importedAt) {
        jdbc.update("""
                INSERT INTO sales_import_references
                    (farm_id, external_reference, fingerprint, sale_id, imported_at)
                VALUES (?, ?, ?, ?, ?)
                """, farmId, externalReference, fingerprint, saleId, importedAt);
    }

    public record ImportReference(String fingerprint, String saleId) {}
    public record ImportHistoryEntry(String externalReference, String saleId, String importedAt,
                                     java.time.LocalDate saleDate, String saleType, String customerName,
                                     String batchCode, java.math.BigDecimal quantity, String unit,
                                     long unitPriceMinor, long totalAmountMinor) {}
}
