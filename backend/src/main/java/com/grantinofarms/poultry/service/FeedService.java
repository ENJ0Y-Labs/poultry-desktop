package com.grantinofarms.poultry.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grantinofarms.poultry.domain.FeedCostCalculator;
import com.grantinofarms.poultry.domain.FeedPurchaseLot;
import com.grantinofarms.poultry.domain.FeedOpeningStockLot;
import com.grantinofarms.poultry.domain.FeedUsageEvent;
import com.grantinofarms.poultry.domain.FeedSaleEvent;
import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.AuditRepository;
import com.grantinofarms.poultry.repository.FeedRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.Map;

@Service
public class FeedService {
    private final FeedRepository repository;
    private final BirdPopulationService populationService;
    private final BirdCostService birdCostService;
    private final AuditRepository auditRepository;
    private final ObjectMapper objectMapper;
    private final CustomerService customerService;

    public FeedService(FeedRepository repository, BirdPopulationService populationService,
                       BirdCostService birdCostService, AuditRepository auditRepository, ObjectMapper objectMapper,
                       CustomerService customerService) {
        this.repository = repository;
        this.populationService = populationService;
        this.birdCostService = birdCostService;
        this.auditRepository = auditRepository;
        this.objectMapper = objectMapper;
        this.customerService = customerService;
    }

    public List<FeedTypeResponse> types() {
        return repository.findTypes(repository.farmId());
    }

    @Transactional
    public FeedTypeResponse createType(FeedTypeCreateRequest request) {
        List<String> applicableTypes = normalizeApplicableTypes(request);
        String scope = legacyScope(applicableTypes);
        String unit = clean(request.unit());
        String name = clean(request.name());
        String brand = cleanNullable(request.brand());
        BigDecimal kgPerUnit = request.kgPerUnit();
        if (request.packageWeightKg() != null && request.packageWeightKg().signum() <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PACKAGE_WEIGHT", "Package weight must be greater than zero, or left blank when unknown.");
        }
        if (kgPerUnit != null && kgPerUnit.signum() <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_CONVERSION",
                    "Kilograms per unit must be greater than zero.");
        }
        if ("kg".equalsIgnoreCase(unit)) {
            if (kgPerUnit != null && kgPerUnit.compareTo(BigDecimal.ONE) != 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_CONVERSION",
                        "A kilogram unit must use a conversion factor of exactly 1.");
            }
            kgPerUnit = BigDecimal.ONE;
        }
        String farmId = repository.farmId();
        if (repository.productIdentityExists(farmId, name, brand, null)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_FEED_PRODUCT",
                    "A feed product with this name and brand already exists.");
        }
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        try {
            repository.insertType(id, farmId, name, unit, scope, kgPerUnit, brand, cleanNullable(request.packagingName()), request.packageWeightKg(), applicableTypes, now);
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_FEED_PRODUCT",
                    "A feed product with this name and brand already exists.");
        }
        auditRepository.append(farmId, "CREATE", "FEED_TYPE", id, null, null,
                "{\"name\":" + jsonString(name) + ",\"brand\":" + jsonString(brand)
                        + ",\"packagingName\":" + jsonString(cleanNullable(request.packagingName()))
                        + ",\"packageWeightKg\":" + (request.packageWeightKg() == null ? "null" : request.packageWeightKg().toPlainString())
                        + ",\"unit\":" + jsonString(unit) + ",\"applicableTypes\":"
                        + applicableTypesJson(applicableTypes) + ",\"kgPerUnit\":"
                        + (kgPerUnit == null ? "null" : kgPerUnit.toPlainString()) + "}", now);
        return repository.findType(id);
    }

    @Transactional
    public FeedTypeResponse updateProductIdentity(String id, FeedTypeUpdateRequest request) {
        FeedTypeResponse type = requireType(id);
        String name = clean(request.name());
        String brand = cleanNullable(request.brand());
        String packagingName = cleanNullable(request.packagingName());
        BigDecimal packageWeightKg = request.packageWeightKg();
        if (packageWeightKg != null && packageWeightKg.signum() <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PACKAGE_WEIGHT",
                    "Package weight must be greater than zero, or left blank when unknown.");
        }
        String farmId = repository.farmId();
        if (!farmId.equals(repository.typeFarmId(id))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "FEED_TYPE_NOT_FOUND", "Feed type not found.");
        }
        if (!"ACTIVE".equals(type.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "FEED_TYPE_NOT_ACTIVE",
                    "Archived feed types cannot be edited.");
        }
        if (repository.productIdentityExists(farmId, name, brand, id)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_FEED_PRODUCT",
                    "A feed product with this name and brand already exists.");
        }
        String now = Instant.now().toString();
        try {
            repository.updateProductIdentity(id, name, brand, packagingName, packageWeightKg, now);
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_FEED_PRODUCT",
                    "A feed product with this name and brand already exists.");
        }
        auditRepository.append(farmId, "UPDATE", "FEED_TYPE", id, "Update feed product identity",
                feedIdentityJson(type.name(), type.brand(), type.packagingName(), type.packageWeightKg()),
                feedIdentityJson(name, brand, packagingName, packageWeightKg), now);
        return repository.findType(id);
    }

    /**
     * Backward-compatible service alias. Feed type edits now change descriptive
     * product identity only; unit and bird applicability are immutable here.
     * Conversion changes use updateConversion().
     */
    @Transactional
    public FeedTypeResponse updateType(String id, FeedTypeUpdateRequest request) {
        return updateProductIdentity(id, request);
    }

    @Transactional
    public FeedTypeResponse updateConversion(String id, FeedTypeConversionRequest request) {
        FeedTypeResponse type = requireType(id);
        BigDecimal kgPerUnit = request.kgPerUnit();
        if (kgPerUnit != null && kgPerUnit.signum() <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_CONVERSION",
                    "Kilograms per unit must be greater than zero, or left blank when unknown.");
        }
        if ("kg".equalsIgnoreCase(type.unit())) {
            if (kgPerUnit == null || kgPerUnit.compareTo(BigDecimal.ONE) != 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_CONVERSION",
                        "A kilogram unit must use a conversion factor of exactly 1.");
            }
            kgPerUnit = BigDecimal.ONE;
        }
        String now = Instant.now().toString();
        repository.updateKgPerUnit(id, kgPerUnit, now);
        auditRepository.append(repository.farmId(), "UPDATE", "FEED_TYPE", id,
                "Update feed kilogram conversion",
                "{\"kgPerUnit\":" + (type.kgPerUnit() == null ? "null" : type.kgPerUnit().toPlainString()) + "}",
                "{\"kgPerUnit\":" + (kgPerUnit == null ? "null" : kgPerUnit.toPlainString()) + "}", now);
        return repository.findType(id);
    }

    @Transactional
    public FeedTypeResponse archiveType(String id) {
        FeedTypeResponse type = requireType(id);
        String now = Instant.now().toString();
        repository.archiveType(id, now);
        auditRepository.append(repository.farmId(), "ARCHIVE", "FEED_TYPE", id,
                "Feed type archived",
                String.format("{\"name\":\"%s\",\"unit\":\"%s\",\"applicableTypes\":%s,\"status\":\"ACTIVE\"}", type.name(), type.unit(), applicableTypesJson(type.applicableTypes())),
                String.format("{\"name\":\"%s\",\"unit\":\"%s\",\"applicableTypes\":%s,\"status\":\"ARCHIVED\"}", type.name(), type.unit(), applicableTypesJson(type.applicableTypes())), now);
        return new FeedTypeResponse(type.id(), type.name(), type.unit(), type.applicableType(), "ARCHIVED", type.kgPerUnit(), type.brand(), type.packagingName(), type.packageWeightKg(), type.applicableTypes());
    }

    @Transactional
    public FeedOpeningBalanceResponse createOpeningBalance(FeedOpeningBalanceRequest request) {
        FeedTypeResponse type = requireType(request.feedTypeId());
        if (!"ACTIVE".equals(type.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "FEED_TYPE_NOT_ACTIVE", "The feed type is archived.");
        }
        String farmId = repository.farmId();
        if (!farmId.equals(repository.typeFarmId(type.id()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_TYPE", "Feed type does not belong to the active farm.");
        }
        if (!type.unit().equalsIgnoreCase(clean(request.unit()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_UNIT", "Opening balance unit must match the feed type unit.");
        }
        LocalDate latestUsage = repository.latestUsageDate(type.id());
        LocalDate latestSale = repository.latestSaleDate(type.id());
        if (latestUsage != null && request.effectiveDate().isBefore(latestUsage)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_OPENING_DATE",
                    "Opening stock cannot be backdated before existing feed usage for this feed type.");
        }
        if (latestSale != null && request.effectiveDate().isBefore(latestSale)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_OPENING_DATE",
                    "Opening stock cannot be backdated before an existing feed sale for this feed type.");
        }
        LocalDate latestOpening = repository.latestOpeningBalanceDate(type.id());
        if (latestOpening != null && request.effectiveDate().isBefore(latestOpening)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_OPENING_DATE",
                    "Opening stock cannot be backdated before the latest opening-stock entry for this feed type.");
        }

        long quantityMilli = toMilli(request.quantity());
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String reason = clean(request.reason());
        repository.insertOpeningBalance(id, farmId, type.id(), request.effectiveDate(),
                quantityMilli, type.unit(), reason, now);
        auditRepository.append(farmId, "CREATE", "FEED_OPENING_BALANCE", id, reason,
                null, String.format("{\"feedTypeId\":\"%s\",\"effectiveDate\":\"%s\",\"quantityMilli\":%d,\"unit\":\"%s\"}",
                        type.id(), request.effectiveDate(), quantityMilli, type.unit()), now);
        return new FeedOpeningBalanceResponse(id, type.id(), type.name(), request.effectiveDate(),
                quantityMilli, type.unit(), reason, now, type.brand());
    }

    public List<FeedOpeningBalanceResponse> openingBalances(String feedTypeId) {
        requireType(feedTypeId);
        return repository.findOpeningBalances(feedTypeId);
    }

    @Transactional
    public FeedPurchaseResponse purchase(FeedPurchaseRequest request) {
        FeedTypeResponse type = requireType(request.feedTypeId());
        if (!"ACTIVE".equals(type.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "FEED_TYPE_NOT_ACTIVE", "The feed type is archived.");
        }
        String farmId = repository.farmId();
        if (!farmId.equals(repository.typeFarmId(type.id()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_TYPE", "Feed type does not belong to the active farm.");
        }
        if (!type.unit().equalsIgnoreCase(clean(request.unit()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_UNIT", "Purchase unit must match the feed type unit.");
        }
        if (request.supplierId() != null && !request.supplierId().isBlank()
                && !repository.supplierBelongsToFarm(request.supplierId().trim(), farmId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SUPPLIER", "Supplier/source does not belong to the active farm.");
        }
        LocalDate latestUsage = repository.latestUsageDate(type.id());
        LocalDate latestSale = repository.latestSaleDate(type.id());
        if (latestUsage != null && request.purchaseDate().isBefore(latestUsage)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_PURCHASE_DATE",
                    "A feed purchase cannot be backdated before existing usage for that feed type.");
        }
        if (latestSale != null && request.purchaseDate().isBefore(latestSale)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_PURCHASE_DATE",
                    "A feed purchase cannot be backdated before an existing feed sale for that feed type.");
        }
        LocalDate latestOpening = repository.latestOpeningBalanceDate(type.id());
        if (latestOpening != null && request.purchaseDate().isBefore(latestOpening)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_PURCHASE_DATE",
                    "A feed purchase cannot be backdated before the latest opening-stock entry for that feed type.");
        }
        LocalDate latestPurchase = repository.latestPurchaseDate(type.id());
        if (latestPurchase != null && request.purchaseDate().isBefore(latestPurchase)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_PURCHASE_DATE",
                    "A feed purchase cannot be backdated before the latest purchase for that feed type.");
        }

        long quantityMilli = toMilli(request.quantity());
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        repository.insertPurchase(id, farmId, type.id(), cleanNullable(request.supplierId()),
                request.purchaseDate(), quantityMilli, type.unit(), request.totalCostMinor(), now);
        String productLabel = type.brand() == null || type.brand().isBlank()
                ? type.name() : type.name() + " (" + type.brand() + ")";
        repository.insertExpense(UUID.randomUUID().toString(), farmId, request.totalCostMinor(),
                request.purchaseDate(), id, "Feed purchase: " + productLabel, now);
        auditRepository.append(farmId, "CREATE", "FEED_PURCHASE", id, null, null,
                "{\"feedTypeId\":" + jsonString(type.id()) + ",\"feedTypeName\":" + jsonString(type.name())
                        + ",\"feedTypeBrand\":" + jsonString(type.brand()) + ",\"quantityMilli\":" + quantityMilli
                        + ",\"totalCostMinor\":" + request.totalCostMinor() + "}", now);
        return new FeedPurchaseResponse(id, type.id(), type.name(), type.unit(),
                request.purchaseDate(), quantityMilli, request.totalCostMinor(),
                quantityMilli, request.totalCostMinor(), type.brand());
    }

    public List<FeedPurchaseHistoryResponse> purchaseHistory() {
        return repository.findPurchaseHistory(repository.farmId());
    }

    public Map<String, Object> usageHistory(String batchId, String feedTypeId,
                                           LocalDate from, LocalDate to, int limit, int offset) {
        String farmId = repository.farmId();
        if (from != null && to != null && from.isAfter(to)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_USAGE_RANGE",
                    "The feed usage start date must be on or before the end date.");
        }
        if (limit < 1 || limit > 100 || offset < 0 || offset > 100_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_USAGE_PAGE",
                    "Feed usage history supports page sizes from 1 to 100 and offsets up to 100000.");
        }
        if (batchId != null && !repository.batchBelongsToFarm(batchId, farmId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
        if (feedTypeId != null) {
            FeedTypeResponse selectedType = requireType(feedTypeId);
            if (!farmId.equals(repository.typeFarmId(selectedType.id()))) {
                throw new ApiException(HttpStatus.NOT_FOUND, "FEED_TYPE_NOT_FOUND", "Feed type not found.");
            }
        }
        List<FeedUsageHistoryResponse> items = repository.findUsageHistory(
                farmId, batchId, feedTypeId, from, to, limit, offset);
        int total = repository.countUsageHistory(farmId, batchId, feedTypeId, from, to);
        return Map.of("items", items, "limit", limit, "offset", offset, "total", total,
                "hasMore", offset + items.size() < total);
    }

    public List<FeedInventoryResponse> inventory(LocalDate asOf) {
        LocalDate effective = asOf == null ? LocalDate.now() : asOf;
        List<FeedInventoryResponse> result = new ArrayList<>();
        for (FeedTypeResponse type : types()) {
            List<FeedPurchaseLot> purchases = repository.findPurchases(type.id(), effective);
            List<FeedOpeningStockLot> openingLots = repository.findOpeningLots(type.id(), effective);
            List<FeedUsageEvent> usages = repository.findUsages(type.id(), effective);
            List<FeedSaleEvent> sales = repository.findSales(type.id(), effective);
            FeedCostCalculator.FifoSnapshot snapshot = FeedCostCalculator.calculate(purchases, openingLots, usages, sales, effective);
            long purchased = purchases.stream().mapToLong(FeedPurchaseLot::quantityMilli).reduce(0L, Math::addExact);
            long opening = openingLots.stream().mapToLong(FeedOpeningStockLot::quantityMilli).reduce(0L, Math::addExact);
            result.add(new FeedInventoryResponse(type.id(), type.name(), type.unit(), purchased, opening,
                    snapshot.consumedQuantityMilli(), snapshot.remainingQuantityMilli(),
                    snapshot.remainingCostMinor(), snapshot.consumedCostMinor(), type.applicableTypes(), type.brand(), type.packagingName(), type.packageWeightKg(),
                    snapshot.soldQuantityMilli(), snapshot.soldCostMinor()));
        }
        return result;
    }

    @Transactional
    public FeedUsageResponse use(String batchId, FeedUsageRequest request) {
        String farmId = requireBatch(batchId);
        String batchType = repository.batchType(batchId);
        if (!"ACTIVE".equals(repository.batchStatus(batchId))) {
            throw new ApiException(HttpStatus.CONFLICT, "BATCH_NOT_ACTIVE",
                    "Feed usage cannot be recorded for a non-ACTIVE batch.");
        }

        FeedTypeResponse type = requireType(request.feedTypeId());
        if (!farmId.equals(repository.typeFarmId(type.id()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_TYPE",
                    "Feed type does not belong to the batch farm.");
        }
        if (!isApplicable(type.applicableTypes(), batchType)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "FEED_TYPE_NOT_APPLICABLE",
                    "This feed type is not configured for the batch type.");
        }
        if (!type.unit().equalsIgnoreCase(clean(request.unit()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_UNIT",
                    "Usage unit must match the feed type unit.");
        }
        if (request.usageDate().isBefore(repository.batchPlacementDate(batchId))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_USAGE_DATE",
                    "Feed usage cannot be dated before the batch placement date.");
        }

        LocalDate latestUsage = repository.latestUsageDate(type.id());
        LocalDate latestSale = repository.latestSaleDate(type.id());
        if (latestUsage != null && request.usageDate().isBefore(latestUsage)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_USAGE_DATE",
                    "Feed usage cannot be backdated before existing usage for that feed type.");
        }
        if (latestSale != null && request.usageDate().isBefore(latestSale)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_USAGE_DATE",
                    "Feed usage cannot be backdated before an existing feed sale for that feed type.");
        }

        long quantityMilli = toMilli(request.quantity());
        FeedUsageEvent proposed = new FeedUsageEvent(
                UUID.randomUUID().toString(), batchId, type.id(), request.usageDate(), quantityMilli, Instant.now()
        );
        List<FeedPurchaseLot> purchases = repository.findPurchases(type.id(), request.usageDate());
        List<FeedOpeningStockLot> openingLots = repository.findOpeningLots(type.id(), request.usageDate());
        List<FeedUsageEvent> existingUsages = repository.findUsages(type.id(), request.usageDate());
        List<FeedSaleEvent> existingSales = repository.findSales(type.id(), request.usageDate());
        FeedCostCalculator.UsageCost usageCost;
        try {
            usageCost = FeedCostCalculator.costBreakdownForUsage(purchases, openingLots, existingUsages, existingSales, proposed);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.CONFLICT, "INSUFFICIENT_FEED", e.getMessage());
        }
        Long feedCost = usageCost.totalCostMinor();
        long knownFeedCost = usageCost.knownCostMinor();

        String reason = request.reason() == null || request.reason().isBlank()
                ? "Production feed usage"
                : request.reason().trim();

        repository.insertUsage(proposed.id(), batchId, type.id(), request.usageDate(),
                quantityMilli, reason, proposed.createdAt().toString());
        if (knownFeedCost > 0) {
            birdCostService.addAdditionalCost(batchId,
                    new BirdAdditionalCostRequest(request.usageDate(), knownFeedCost, "Feed usage: " + type.name()));
        }

        auditRepository.append(farmId, "CREATE", "FEED_USAGE", proposed.id(), null, null,
                String.format("{\"batchId\":\"%s\",\"feedTypeId\":\"%s\",\"quantityMilli\":%d,\"feedCostMinor\":%s,\"knownFeedCostMinor\":%d,\"reason\":\"%s\"}",
                        batchId, type.id(), quantityMilli, feedCost == null ? "null" : feedCost.toString(), knownFeedCost, reason), proposed.createdAt().toString());

        return new FeedUsageResponse(proposed.id(), batchId, type.id(), type.name(), type.unit(),
                request.usageDate(), quantityMilli, feedCost, knownFeedCost);
    }

    /**
     * Calculates FIFO feed consumption for the whole farm over an inclusive date range.
     * FIFO is evaluated against the complete history through {@code to}; only usage events
     * inside the requested range contribute to the returned period totals.
     */
    public FarmFeedUsageSummary farmUsageSummary(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            throw new IllegalArgumentException("A valid farm feed usage date range is required.");
        }

        long consumedQuantity = 0L;
        long knownCost = 0L;
        boolean unknownCost = false;
        java.util.Set<String> units = new java.util.TreeSet<>();

        for (FeedTypeResponse type : types()) {
            List<FeedUsageEvent> usages = repository.findUsages(type.id(), to);
            List<FeedSaleEvent> sales = repository.findSales(type.id(), to);
            List<FeedUsageEvent> periodUsages = usages.stream()
                    .filter(usage -> !usage.usageDate().isBefore(from))
                    .toList();
            if (periodUsages.isEmpty()) continue;

            units.add(type.unit());
            FeedCostCalculator.FifoSnapshot snapshot = FeedCostCalculator.calculate(
                    repository.findPurchases(type.id(), to),
                    repository.findOpeningLots(type.id(), to),
                    usages,
                    sales,
                    to
            );
            for (FeedUsageEvent usage : periodUsages) {
                consumedQuantity = Math.addExact(consumedQuantity, usage.quantityMilli());
                if (!snapshot.usageCostsMinor().containsKey(usage.id())
                        || snapshot.usageCostsMinor().get(usage.id()) == null) {
                    unknownCost = true;
                }
                knownCost = Math.addExact(knownCost,
                        snapshot.usageKnownCostsMinor().getOrDefault(usage.id(), 0L));
            }
        }

        return new FarmFeedUsageSummary(consumedQuantity,
                unknownCost ? null : knownCost, knownCost, List.copyOf(units));
    }

    public BatchFeedCostResponse batchCost(String batchId, LocalDate asOf) {
        requireBatch(batchId);
        LocalDate effective = asOf == null ? LocalDate.now() : asOf;
        List<FeedUsageEvent> usages = repository.findBatchUsages(batchId, effective);
        long totalQuantity = 0L;
        long knownTotalCost = 0L;
        long unpricedQuantity = 0L;
        boolean totalCostUnknown = false;
        List<String> feedTypeIds = usages.stream().map(FeedUsageEvent::feedTypeId).distinct().toList();

        for (String feedTypeId : feedTypeIds) {
            List<FeedPurchaseLot> purchases = repository.findPurchases(feedTypeId, effective);
            List<FeedOpeningStockLot> openingLots = repository.findOpeningLots(feedTypeId, effective);
            List<FeedUsageEvent> allUsages = repository.findUsages(feedTypeId, effective);
            List<FeedSaleEvent> sales = repository.findSales(feedTypeId, effective);
            FeedCostCalculator.FifoSnapshot snapshot = FeedCostCalculator.calculate(purchases, openingLots, allUsages, sales, effective);
            for (FeedUsageEvent usage : usages) {
                if (feedTypeId.equals(usage.feedTypeId())) {
                    totalQuantity = Math.addExact(totalQuantity, usage.quantityMilli());
                    if (snapshot.usageCostsMinor().get(usage.id()) == null) totalCostUnknown = true;
                    knownTotalCost = Math.addExact(knownTotalCost,
                            snapshot.usageKnownCostsMinor().getOrDefault(usage.id(), 0L));
                    unpricedQuantity = Math.addExact(unpricedQuantity,
                            snapshot.usageUnpricedQuantitiesMilli().getOrDefault(usage.id(), 0L));
                }
            }
        }

        int currentBirds = populationService.get(batchId, effective).currentBirds();
        Long totalCost = totalCostUnknown ? null : knownTotalCost;
        Long perBird = totalQuantity > 0 && currentBirds > 0 && totalCost != null ? totalCost / currentBirds : null;
        return new BatchFeedCostResponse(batchId, effective, currentBirds, totalQuantity,
                totalCost, perBird, knownTotalCost, unpricedQuantity);
    }

    @Transactional
    public FeedSaleResponse createSale(FeedSaleRequest request, String idempotencyKey) {
        RoleAuthorization.requireReviewer();
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 128) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "IDEMPOTENCY_KEY_REQUIRED",
                    "A valid idempotency key is required for a feed sale.");
        }
        String farmId = repository.farmId();
        long quantityMilli = toMilli(request.quantity());
        FeedSaleResponse previous = repository.findSaleByIdempotencyKey(farmId, idempotencyKey.trim());
        if (previous != null) {
            boolean same = previous.feedTypeId().equals(request.feedTypeId())
                    && previous.saleDate().equals(request.saleDate())
                    && previous.quantityMilli() == quantityMilli
                    && previous.unitPriceMinor() == request.unitPriceMinor()
                    && previous.customerName().equalsIgnoreCase(request.customerName().trim());
            if (!same) throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED",
                    "This sale submission key was already used for different sale details.");
            return previous;
        }

        FeedTypeResponse type = requireType(request.feedTypeId());
        if (!"ACTIVE".equals(type.status()) || !farmId.equals(repository.typeFarmId(type.id()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_TYPE",
                    "Select an active feed product belonging to this farm.");
        }
        LocalDate latestUsage = repository.latestUsageDate(type.id());
        LocalDate latestSale = repository.latestSaleDate(type.id());
        if (latestUsage != null && request.saleDate().isBefore(latestUsage)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_SALE_DATE",
                    "A feed sale cannot be backdated before existing feed usage for this feed type.");
        }
        if (latestSale != null && request.saleDate().isBefore(latestSale)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_SALE_DATE",
                    "A feed sale cannot be backdated before the latest feed sale for this feed type.");
        }
        long totalAmountMinor;
        try {
            totalAmountMinor = request.quantity().multiply(BigDecimal.valueOf(request.unitPriceMinor()))
                    .setScale(0, RoundingMode.HALF_UP).longValueExact();
        } catch (ArithmeticException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_SALE_AMOUNT",
                    "The sale total exceeds the supported money range.");
        }
        if (totalAmountMinor <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_SALE_AMOUNT",
                    "The sale total must be greater than zero.");
        }

        Instant now = Instant.now();
        FeedSaleEvent proposed = new FeedSaleEvent(UUID.randomUUID().toString(), type.id(),
                request.saleDate(), quantityMilli, now);
        FeedCostCalculator.SaleCost saleCost;
        try {
            saleCost = FeedCostCalculator.costBreakdownForSale(
                    repository.findPurchases(type.id(), request.saleDate()),
                    repository.findOpeningLots(type.id(), request.saleDate()),
                    repository.findUsages(type.id(), request.saleDate()),
                    repository.findSales(type.id(), request.saleDate()),
                    proposed);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.CONFLICT, "INSUFFICIENT_FEED", e.getMessage());
        }

        var customer = customerService.requireForSale(null, request.customerName());
        repository.insertSale(proposed.id(), farmId, type.id(), customer.id(), request.saleDate(),
                quantityMilli, type.unit(), request.unitPriceMinor(), totalAmountMinor,
                saleCost.totalCostMinor(), saleCost.knownCostMinor(), saleCost.unpricedQuantityMilli(),
                idempotencyKey.trim(), now.toString());
        for (FeedCostCalculator.SaleAllocation allocation : saleCost.allocations()) {
            repository.insertSaleAllocation(UUID.randomUUID().toString(), proposed.id(),
                    allocation.lotType(), allocation.lotId(), allocation.quantityMilli(), allocation.costMinor());
        }
        auditRepository.append(farmId, "CREATE", "FEED_SALE", proposed.id(), null, null,
                json(Map.of("feedTypeId", type.id(), "quantityMilli", quantityMilli,
                        "saleDate", request.saleDate().toString(), "customerId", customer.id(),
                        "totalAmountMinor", totalAmountMinor,
                        "costMinor", saleCost.totalCostMinor() == null ? "unknown" : saleCost.totalCostMinor(),
                        "knownCostMinor", saleCost.knownCostMinor(),
                        "unpricedQuantityMilli", saleCost.unpricedQuantityMilli())), now.toString());
        return repository.findSale(farmId, proposed.id());
    }

    public List<FeedSaleResponse> sales(LocalDate asOf) {
        return repository.findSaleHistory(repository.farmId(), null, asOf);
    }

    @Transactional
    public FeedSaleResponse reverseSale(String saleId, FeedSaleReversalRequest request) {
        RoleAuthorization.requireReviewer();
        String reason = request == null || request.reason() == null ? "" : request.reason().trim();
        if (reason.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "REVERSAL_REASON_REQUIRED",
                    "A reason is required to reverse a posted feed sale.");
        }
        String farmId = repository.farmId();
        FeedSaleResponse sale = repository.findSale(farmId, saleId);
        if (sale == null) throw new ApiException(HttpStatus.NOT_FOUND, "FEED_SALE_NOT_FOUND", "Feed sale not found.");
        if (sale.reversed()) throw new ApiException(HttpStatus.CONFLICT, "FEED_SALE_ALREADY_REVERSED",
                "This feed sale has already been reversed.");
        FeedSaleEvent event = new FeedSaleEvent(sale.id(), sale.feedTypeId(), sale.saleDate(),
                sale.quantityMilli(), Instant.parse(sale.createdAt()));
        if (repository.hasLaterFeedUseOrSale(sale.feedTypeId(), sale.saleDate(), event.createdAt())) {
            throw new ApiException(HttpStatus.CONFLICT, "FEED_SALE_HAS_LATER_MOVEMENTS",
                    "A later feed usage or sale depends on this allocation. Correct those later movements through an approved workflow before reversing this sale.");
        }
        String now = Instant.now().toString();
        repository.insertReversal(UUID.randomUUID().toString(), farmId, sale.id(), reason,
                RoleAuthorization.requireAuthenticated(), now);
        auditRepository.append(farmId, "VOID", "FEED_SALE", sale.id(), reason,
                json(Map.of("totalAmountMinor", sale.totalAmountMinor(),
                        "quantityMilli", sale.quantityMilli())),
                json(Map.of("status", "REVERSED", "reason", reason)), now);
        return repository.findSale(farmId, sale.id());
    }

    public List<String> batchUsageUnits(String batchId, LocalDate from, LocalDate to) {
        requireBatch(batchId);
        com.grantinofarms.poultry.domain.ReportDateRange range =
                com.grantinofarms.poultry.domain.ReportDateRange.require(from, to);
        return repository.findBatchUsageUnits(batchId, range.from(), range.to());
    }

    public BatchFeedCostResponse batchCost(String batchId, LocalDate from, LocalDate to) {
        requireBatch(batchId);
        com.grantinofarms.poultry.domain.ReportDateRange range =
                com.grantinofarms.poultry.domain.ReportDateRange.require(from, to);
        List<FeedUsageEvent> usages = repository.findBatchUsages(batchId, range.from(), range.to());
        long totalQuantity = 0L;
        long knownTotalCost = 0L;
        long unpricedQuantity = 0L;
        boolean totalCostUnknown = false;
        List<String> feedTypeIds = usages.stream().map(FeedUsageEvent::feedTypeId).distinct().toList();

        for (String feedTypeId : feedTypeIds) {
            List<FeedPurchaseLot> purchases = repository.findPurchases(feedTypeId, range.to());
            List<FeedOpeningStockLot> openingLots = repository.findOpeningLots(feedTypeId, range.to());
            List<FeedUsageEvent> allUsages = repository.findUsages(feedTypeId, range.to());
            List<FeedSaleEvent> sales = repository.findSales(feedTypeId, range.to());
            FeedCostCalculator.FifoSnapshot snapshot =
                    FeedCostCalculator.calculate(purchases, openingLots, allUsages, sales, range.to());
            for (FeedUsageEvent usage : usages) {
                if (feedTypeId.equals(usage.feedTypeId())) {
                    totalQuantity = Math.addExact(totalQuantity, usage.quantityMilli());
                    if (snapshot.usageCostsMinor().get(usage.id()) == null) totalCostUnknown = true;
                    knownTotalCost = Math.addExact(knownTotalCost,
                            snapshot.usageKnownCostsMinor().getOrDefault(usage.id(), 0L));
                    unpricedQuantity = Math.addExact(unpricedQuantity,
                            snapshot.usageUnpricedQuantitiesMilli().getOrDefault(usage.id(), 0L));
                }
            }
        }

        int currentBirds = populationService.get(batchId, range.to()).currentBirds();
        Long totalCost = totalCostUnknown ? null : knownTotalCost;
        Long perBird = totalQuantity > 0 && currentBirds > 0 && totalCost != null
                ? totalCost / currentBirds : null;
        return new BatchFeedCostResponse(batchId, range.to(), currentBirds, totalQuantity,
                totalCost, perBird, knownTotalCost, unpricedQuantity);
    }

    private FeedTypeResponse requireType(String id) {
        FeedTypeResponse type = repository.findType(id);
        if (type == null) throw new ApiException(HttpStatus.NOT_FOUND, "FEED_TYPE_NOT_FOUND", "Feed type not found.");
        return type;
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Unable to serialize audit data", e);
        }
    }

    private String requireBatch(String batchId) {
        try {
            return repository.batchFarmId(batchId);
        } catch (org.springframework.dao.EmptyResultDataAccessException e) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
    }

    private long toMilli(BigDecimal quantity) {
        try {
            return quantity.setScale(3, RoundingMode.UNNECESSARY).movePointRight(3).longValueExact();
        } catch (ArithmeticException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_QUANTITY",
                    "Feed quantity can have at most 3 decimal places.");
        }
    }

    private boolean isApplicable(List<String> applicableTypes, String batchType) {
        return applicableTypes.contains(batchType);
    }

    private List<String> normalizeApplicableTypes(FeedTypeCreateRequest request) {
        List<String> requested;
        if (request.applicableTypes() != null) {
            requested = request.applicableTypes().stream()
                    .filter(value -> value != null)
                    .map(this::normalizeScope)
                    .distinct()
                    .toList();
        } else {
            String legacy = normalizeScope(request.applicableType());
            requested = "BOTH".equals(legacy)
                    ? List.of("LAYER", "BROILER", "TURKEY")
                    : List.of(legacy);
        }
        List<String> supported = List.of("LAYER", "BROILER", "TURKEY");
        if (requested.isEmpty() || requested.stream().anyMatch(type -> !supported.contains(type))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEED_SCOPE",
                    "Select at least one supported bird type: LAYER, BROILER, or TURKEY.");
        }
        return supported.stream().filter(requested::contains).toList();
    }

    private String legacyScope(List<String> applicableTypes) {
        return applicableTypes.size() == 3 ? "BOTH"
                : applicableTypes.size() == 1 ? applicableTypes.get(0) : "BOTH";
    }

    private String applicableTypesJson(List<String> applicableTypes) {
        return "[" + applicableTypes.stream().map(type -> "\"" + type + "\"")
                .collect(java.util.stream.Collectors.joining(",")) + "]";
    }

    private String normalizeScope(String value) {
        return value == null ? "" : value.trim().toUpperCase();
    }

    private String clean(String value) {
        return value == null ? null : value.trim();
    }

    private String feedIdentityJson(String name, String brand, String packagingName, BigDecimal packageWeightKg) {
        return "{\"name\":" + jsonString(name) + ",\"brand\":" + jsonString(brand)
                + ",\"packagingName\":" + jsonString(packagingName)
                + ",\"packageWeightKg\":" + (packageWeightKg == null ? "null" : packageWeightKg.toPlainString()) + "}";
    }

    private String jsonString(String value) {
        if (value == null) return "null";
        return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r") + "\"";
    }

    private String cleanNullable(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
