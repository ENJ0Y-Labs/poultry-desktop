package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.FarmRepository;
import com.grantinofarms.poultry.repository.SalesImportRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
public class SalesHistoryCsvImportService {
    private static final Set<String> SALE_TYPES = Set.of("EGG", "BROILER", "TURKEY");
    private static final List<String> HEADERS = List.of(
            "external_reference", "batch_code", "sale_type", "sale_date",
            "customer_name", "quantity", "unit_price_naira", "confirmed_below_target"
    );
    private static final List<String> REQUIRED_HEADERS = List.of(
            "external_reference", "batch_code", "sale_type", "sale_date",
            "customer_name", "quantity", "unit_price_naira"
    );

    private final BatchService batches;
    private final EggManagementService eggs;
    private final BroilerProductionService broilers;
    private final PricingService pricing;
    private final SalesService sales;
    private final SalesImportRepository imports;
    private final FarmRepository farms;

    public SalesHistoryCsvImportService(BatchService batches, EggManagementService eggs,
                                        BroilerProductionService broilers, PricingService pricing,
                                        SalesService sales, SalesImportRepository imports,
                                        FarmRepository farms) {
        this.batches = batches;
        this.eggs = eggs;
        this.broilers = broilers;
        this.pricing = pricing;
        this.sales = sales;
        this.imports = imports;
        this.farms = farms;
    }

    public List<SalesImportRepository.ImportHistoryEntry> history() {
        return imports.findRecent(requireFarmId(), 20);
    }

    public Map<String, Object> preview(CsvImportRequest request) {
        Validation validation = validate(request);
        return Map.of(
                "module", "sales",
                "valid", validation.errors == 0,
                "imported", 0,
                "duplicates", validation.duplicates,
                "rejected", validation.errors,
                "warnings", validation.warningCount,
                "totalAmountMinor", validation.totalAmountMinor,
                "rows", validation.results
        );
    }

    @Transactional
    public Map<String, Object> importRecords(CsvImportRequest request) {
        Validation validation = validate(request);
        if (validation.errors > 0) {
            Row first = validation.rows.stream().filter(row -> !row.errors.isEmpty()).findFirst().orElseThrow();
            throw new ApiException(HttpStatus.BAD_REQUEST, "CSV_IMPORT_ROW_INVALID",
                    "CSV row " + first.rowNumber + ": " + String.join(" ", first.errors)
                            + " No rows were imported.");
        }

        String farmId = requireFarmId();
        List<Row> accepted = validation.rows.stream().filter(row -> !row.duplicate)
                .sorted(Comparator.comparing((Row row) -> row.date).thenComparingInt(row -> row.rowNumber))
                .toList();
        int imported = 0;
        int duplicates = validation.duplicates;
        long totalAmountMinor = 0;

        for (Row row : accepted) {
            // The margin and all production constraints are rechecked against the
            // transaction state immediately before each normal sale write.
            String saleId;
            try {
                if ("EGG".equals(row.saleType)) {
                    EggSaleResponse created = eggs.addSale(row.batch.id(), new EggSaleRequest(
                            row.date, row.customerName, row.quantity, row.unitPriceMinor));
                    saleId = created.id();
                } else {
                    boolean belowTarget = pricing.requiresBelowTargetConfirmation(
                            row.batch.id(), row.birdQuantity, row.unitPriceMinor, row.date);
                    if (belowTarget && !row.confirmedBelowTarget) {
                        throw new ApiException(HttpStatus.CONFLICT, "BELOW_TARGET_CONFIRMATION_REQUIRED",
                                "This bird sale is below the configured target margin. Set confirmed_below_target=true only after reviewing the exception.");
                    }
                    BirdSaleResponse created = broilers.addSale(row.batch.id(), new BirdSaleRequest(
                            row.date, row.birdQuantity, row.unitPriceMinor, row.customerName,
                            belowTarget && row.confirmedBelowTarget, null));
                    saleId = created.id();
                }
                imports.insert(farmId, row.externalReference, row.fingerprint, saleId, java.time.Instant.now().toString());
            } catch (ApiException ex) {
                throw new ApiException(HttpStatus.CONFLICT, "SALES_IMPORT_ROW_FAILED",
                        "CSV row " + row.rowNumber + " could not be imported: " + ex.getMessage()
                                + " The complete import was rolled back.");
            } catch (org.springframework.dao.DataAccessException ex) {
                throw new ApiException(HttpStatus.CONFLICT, "SALES_IMPORT_COMMIT_CONSTRAINT_FAILED",
                        "CSV row " + row.rowNumber + " was rejected by a database constraint while committing a linked sale or import reference. The complete import was rolled back.");
            }
            imported++;
            try {
                totalAmountMinor = Math.addExact(totalAmountMinor, row.totalAmountMinor);
            } catch (ArithmeticException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "SALES_IMPORT_TOTAL_OVERFLOW",
                        "The total value of this import exceeds the supported range. No rows were imported.");
            }
        }

        return Map.of("module", "sales", "imported", imported, "duplicates", duplicates,
                "rejected", 0, "totalAmountMinor", totalAmountMinor);
    }

    private Validation validate(CsvImportRequest request) {
        String module = request.module() == null ? "" : request.module().trim().toLowerCase(Locale.ROOT);
        if (!"sales".equals(module)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "IMPORT_MODULE_UNSUPPORTED",
                    "The sales importer only accepts the sales module.");
        }
        List<Map<String, String>> records = request.records() == null ? List.of() : request.records();
        if (records.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CSV_IMPORT_EMPTY", "The import contains no data rows.");
        }

        Map<String, BatchResponse> batchByCode = new HashMap<>();
        for (BatchResponse batch : batches.list()) {
            batchByCode.put(batch.code().trim().toUpperCase(Locale.ROOT), batch);
        }
        Map<String, SalesImportRepository.ImportReference> fileReferences = new HashMap<>();
        String farmId = requireFarmId();
        List<SaleResponse> existingSales = sales.list(null, null, null, LocalDate.of(9999, 12, 31));
        Set<String> existingSaleKeys = new HashSet<>();
        for (SaleResponse sale : existingSales) {
            existingSaleKeys.add(saleDetailsKey(sale.batchId(), sale.saleType(), sale.saleDate(),
                    sale.customerName(), sale.quantity(), sale.unitPriceMinor()));
        }
        Map<String, String> fileSaleFingerprints = new HashMap<>();
        List<Row> parsed = new ArrayList<>();
        int duplicates = 0;

        for (int index = 0; index < records.size(); index++) {
            int rowNumber = index + 2;
            Row row = new Row(rowNumber);
            Map<String, String> values = normalize(records.get(index), row.errors, rowNumber);
            String externalReference = clean(values.get("external_reference"));
            if (externalReference == null) row.errors.add("external_reference is required and must be stable across retries.");
            else if (externalReference.length() > 150) row.errors.add("external_reference cannot exceed 150 characters.");
            else row.externalReference = externalReference.toUpperCase(Locale.ROOT);

            String batchCode = clean(values.get("batch_code"));
            if (batchCode == null) row.errors.add("batch_code is required.");
            else {
                row.batch = batchByCode.get(batchCode.toUpperCase(Locale.ROOT));
                if (row.batch == null) row.errors.add("No batch matches batch_code '" + batchCode + "' on this farm.");
            }

            String rawType = clean(values.get("sale_type"));
            row.saleType = rawType == null ? null : rawType.toUpperCase(Locale.ROOT);
            if (row.saleType == null || !SALE_TYPES.contains(row.saleType)) {
                row.errors.add("sale_type must be EGG, BROILER, or TURKEY.");
            } else if (row.batch != null) {
                String expectedBatchType = "EGG".equals(row.saleType) ? "LAYER" : row.saleType;
                if (!expectedBatchType.equals(row.batch.type())) {
                    row.errors.add("sale_type must match the referenced batch type (" + row.batch.type() + ").");
                }
            }

            try {
                String rawDate = clean(values.get("sale_date"));
                if (rawDate == null) row.errors.add("sale_date is required in YYYY-MM-DD format.");
                else row.date = LocalDate.parse(rawDate);
            } catch (DateTimeParseException ex) {
                row.errors.add("sale_date must be a real date in YYYY-MM-DD format.");
            }
            if (row.batch != null) {
                if (!"ACTIVE".equals(row.batch.status())) row.errors.add("The referenced batch is not ACTIVE.");
                if (row.date != null && row.date.isBefore(row.batch.placementDate())) {
                    row.errors.add("sale_date cannot be before batch placement date " + row.batch.placementDate() + ".");
                }
            }

            row.customerName = required(values, "customer_name", row.errors);
            if (row.customerName != null && row.customerName.length() > 200) {
                row.errors.add("customer_name cannot exceed 200 characters.");
            }
            row.confirmedBelowTarget = parseBoolean(values.get("confirmed_below_target"), row.errors);

            parseQuantityAndPrice(row, values);
            if (row.errors.isEmpty()) {
                row.fingerprint = fingerprint(row);
                SalesImportRepository.ImportReference priorInFile = fileReferences.putIfAbsent(
                        row.externalReference, new SalesImportRepository.ImportReference(row.fingerprint, null));
                if (priorInFile != null) {
                    if (priorInFile.fingerprint().equals(row.fingerprint)) row.duplicate = true;
                    else row.errors.add("external_reference is repeated in this file with different sale details.");
                } else {
                    SalesImportRepository.ImportReference prior = imports.find(farmId, row.externalReference);
                    if (prior != null) {
                        if (prior.fingerprint().equals(row.fingerprint)) row.duplicate = true;
                        else row.errors.add("external_reference has already been used for a different sale.");
                    }
                }
                if (!row.duplicate && row.errors.isEmpty()) {
                    String priorReference = fileSaleFingerprints.putIfAbsent(row.fingerprint, row.externalReference);
                    if (priorReference != null && !priorReference.equals(row.externalReference)) {
                        row.warnings.add("An identical sale appears earlier in this file under a different external reference. Confirm that these are separate transactions.");
                    }
                    if (existingSaleKeys.contains(saleDetailsKey(row.batch.id(), row.saleType, row.date,
                            row.customerName, row.quantity, row.unitPriceMinor))) {
                        row.warnings.add("A sale with the same batch, date, customer, quantity, and price already exists under another reference. Confirm that this is a separate transaction.");
                    }
                }
                if (row.duplicate) duplicates++;
            }
            parsed.add(row);
        }

        // Re-run the same dated egg-inventory and bird-population constraints used
        // by normal entry, including earlier rows from this file in chronological order.
        Map<String, List<Row>> acceptedByBatch = new HashMap<>();
        parsed.stream().filter(row -> row.errors.isEmpty() && !row.duplicate)
                .sorted(Comparator.comparing((Row row) -> row.date).thenComparingInt(row -> row.rowNumber))
                .forEach(row -> {
                    List<Row> accepted = acceptedByBatch.computeIfAbsent(row.batch.id(), ignored -> new ArrayList<>());
                    List<Row> candidateRows = new ArrayList<>(accepted);
                    candidateRows.add(row);
                    try {
                        if ("EGG".equals(row.saleType)) {
                            List<EggSaleRequest> proposed = candidateRows.stream().map(item ->
                                    new EggSaleRequest(item.date, item.customerName, item.quantity, item.unitPriceMinor)).toList();
                            eggs.validateHistoricalSales(row.batch.id(), proposed);
                        } else {
                            List<BirdSaleRequest> proposed = candidateRows.stream().map(item ->
                                    new BirdSaleRequest(item.date, item.birdQuantity, item.unitPriceMinor,
                                            item.customerName, item.confirmedBelowTarget, null)).toList();
                            broilers.validateHistoricalSales(row.batch.id(), proposed);
                            boolean belowTarget = pricing.requiresBelowTargetConfirmation(
                                    row.batch.id(), row.birdQuantity, row.unitPriceMinor, row.date);
                            if (belowTarget && !row.confirmedBelowTarget) {
                                row.errors.add("This sale is below the configured target margin. Set confirmed_below_target=true only after reviewing the exception.");
                            } else if (belowTarget) {
                                row.warnings.add("Below-target pricing has been explicitly confirmed and will be audited.");
                            }
                        }
                        if (row.errors.isEmpty()) accepted.add(row);
                    } catch (ApiException ex) {
                        row.errors.add(ex.getMessage());
                    }
                });

        int errors = 0;
        int warningCount = 0;
        long totalAmountMinor = 0;
        List<Map<String, Object>> results = new ArrayList<>();
        for (Row row : parsed) {
            if (!row.errors.isEmpty()) errors++;
            warningCount += row.warnings.size();
            if (row.errors.isEmpty() && !row.duplicate) {
                try {
                    totalAmountMinor = Math.addExact(totalAmountMinor, row.totalAmountMinor);
                } catch (ArithmeticException ex) {
                    row.errors.add("The total import value exceeds the supported range.");
                    errors++;
                }
            }
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("rowNumber", row.rowNumber);
            result.put("valid", row.errors.isEmpty());
            result.put("duplicate", row.duplicate);
            result.put("possibleDuplicate", !row.warnings.isEmpty());
            result.put("errors", List.copyOf(row.errors));
            result.put("warnings", List.copyOf(row.warnings));
            result.put("totalAmountMinor", row.totalAmountMinor);
            results.add(result);
        }
        return new Validation(parsed, results, errors, duplicates, warningCount, totalAmountMinor);
    }

    private void parseQuantityAndPrice(Row row, Map<String, String> values) {
        try {
            String raw = clean(values.get("quantity"));
            if (raw == null) throw new NumberFormatException();
            row.quantity = new BigDecimal(raw);
            if (row.quantity.signum() <= 0) throw new NumberFormatException();
            if ("BROILER".equals(row.saleType) || "TURKEY".equals(row.saleType)) {
                row.birdQuantity = row.quantity.intValueExact();
                if (row.birdQuantity <= 0) throw new NumberFormatException();
            }
        } catch (NumberFormatException | ArithmeticException ex) {
            row.errors.add("quantity must be positive; bird sales require a positive whole number of birds, while egg sales use crates.");
        }

        try {
            String raw = clean(values.get("unit_price_naira"));
            if (raw == null) throw new NumberFormatException();
            BigDecimal naira = new BigDecimal(raw).setScale(2, RoundingMode.UNNECESSARY);
            if (naira.signum() <= 0) throw new NumberFormatException();
            row.unitPriceMinor = naira.movePointRight(2).longValueExact();
        } catch (NumberFormatException | ArithmeticException ex) {
            row.errors.add("unit_price_naira must be a positive amount with at most two decimal places.");
        }

        if (row.quantity != null && row.unitPriceMinor != null) {
            try {
                row.totalAmountMinor = row.quantity.multiply(BigDecimal.valueOf(row.unitPriceMinor))
                        .setScale(0, RoundingMode.UNNECESSARY).longValueExact();
                if (row.totalAmountMinor <= 0) throw new ArithmeticException();
            } catch (ArithmeticException ex) {
                row.errors.add("quantity multiplied by unit_price_naira must produce a positive whole number of kobo.");
            }
        }
    }

    private Map<String, String> normalize(Map<String, String> source, List<String> errors, int rowNumber) {
        Map<String, String> values = new LinkedHashMap<>();
        if (source == null) {
            errors.add("CSV row " + rowNumber + " is empty or malformed.");
            return values;
        }
        for (Map.Entry<String, String> entry : source.entrySet()) {
            String original = entry.getKey();
            if (original == null) {
                errors.add("CSV row " + rowNumber + " contains a column without a header.");
                continue;
            }
            String key = original.replace("\uFEFF", "").trim().toLowerCase(Locale.ROOT)
                    .replaceAll("[\\s-]+", "_");
            if (key.isEmpty()) errors.add("CSV row " + rowNumber + " contains an empty column header.");
            else if (values.containsKey(key)) errors.add("CSV row " + rowNumber + " contains duplicate column '" + key + "'.");
            else values.put(key, entry.getValue());
        }
        for (Map.Entry<String, String> entry : values.entrySet()) {
            if (entry.getValue() != null && entry.getValue().length() > 10000) {
                errors.add("Column '" + entry.getKey() + "' exceeds the 10000 character limit.");
            }
            if (!HEADERS.contains(entry.getKey())) errors.add("Unexpected column '" + entry.getKey() + "'.");
        }
        for (String header : REQUIRED_HEADERS) if (!values.containsKey(header)) errors.add("Missing column '" + header + "'.");
        return values;
    }

    private String required(Map<String, String> values, String field, List<String> errors) {
        String value = clean(values.get(field));
        if (value == null) errors.add(field + " is required.");
        return value;
    }

    private boolean parseBoolean(String value, List<String> errors) {
        String clean = clean(value);
        if (clean == null || clean.isEmpty() || "false".equalsIgnoreCase(clean)) return false;
        if ("true".equalsIgnoreCase(clean)) return true;
        errors.add("confirmed_below_target must be true or false.");
        return false;
    }

    private String fingerprint(Row row) {
        String canonical = canonical(row.batch.id(), row.saleType, row.date.toString(),
                row.customerName.trim().toLowerCase(Locale.ROOT),
                row.quantity.stripTrailingZeros().toPlainString(), String.valueOf(row.unitPriceMinor));
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (java.security.NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable.", ex);
        }
    }

    private String saleDetailsKey(String batchId, String saleType, LocalDate date,
                                  String customerName, BigDecimal quantity, long unitPriceMinor) {
        return canonical(batchId, saleType, date.toString(),
                customerName.trim().toLowerCase(Locale.ROOT),
                quantity.stripTrailingZeros().toPlainString(), String.valueOf(unitPriceMinor));
    }

    private String canonical(String... values) {
        StringBuilder result = new StringBuilder();
        for (String value : values) result.append(value.length()).append(':').append(value);
        return result.toString();
    }

    private String requireFarmId() {
        var farm = farms.findActive();
        if (farm == null) throw new ApiException(HttpStatus.NOT_FOUND, "FARM_NOT_FOUND", "No active farm exists.");
        return farm.id();
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static final class Row {
        final int rowNumber;
        final List<String> errors = new ArrayList<>();
        final List<String> warnings = new ArrayList<>();
        BatchResponse batch;
        String externalReference, saleType, customerName, fingerprint;
        LocalDate date;
        BigDecimal quantity;
        Integer birdQuantity;
        Long unitPriceMinor, totalAmountMinor;
        boolean confirmedBelowTarget, duplicate;
        Row(int rowNumber) { this.rowNumber = rowNumber; }
    }

    private record Validation(List<Row> rows, List<Map<String, Object>> results,
                              int errors, int duplicates, int warningCount, long totalAmountMinor) {}
}
