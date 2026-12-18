package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.domain.EggInventoryCalculator;
import com.grantinofarms.poultry.dto.*;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.AuditRepository;
import com.grantinofarms.poultry.repository.EggManagementRepository;
import com.grantinofarms.poultry.repository.FarmRepository;
import com.grantinofarms.poultry.repository.FarmSettingsRepository;
import com.grantinofarms.poultry.repository.SalesRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.ArrayList;
import java.util.UUID;

@Service
public class EggManagementService {
    private final EggManagementRepository repository;
    private final FarmRepository farmRepository;
    private final FarmSettingsRepository settingsRepository;
    private final AuditRepository auditRepository;
    private final CustomerService customerService;
    private final SalesRepository salesRepository;

    public EggManagementService(EggManagementRepository repository,
                                FarmRepository farmRepository,
                                FarmSettingsRepository settingsRepository,
                                AuditRepository auditRepository,
                                CustomerService customerService,
                                SalesRepository salesRepository) {
        this.repository = repository;
        this.farmRepository = farmRepository;
        this.settingsRepository = settingsRepository;
        this.auditRepository = auditRepository;
        this.customerService = customerService;
        this.salesRepository = salesRepository;
    }

    @Transactional
    public EggCollectionResponse addCollection(String batchId, EggCollectionRequest request) {
        String farmId = requireActiveLayer(batchId);
        validateDate(batchId, request.recordDate());

        int good = request.good();
        int cracked = request.cracked();
        EggInventoryCalculator.totalCollected(good, cracked);

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String notes = cleanNullable(request.notes());
        repository.insertCollection(id, batchId, request.recordDate(), good, cracked, notes, now);
        auditRepository.append(farmId, "CREATE", "EGG_COLLECTION", id, notes, null,
                String.format("{\"batchId\":\"%s\",\"recordDate\":\"%s\",\"good\":%d,\"cracked\":%d}",
                        batchId, request.recordDate(), good, cracked), now);
        return new EggCollectionResponse(id, batchId, request.recordDate(), good, cracked,
                good + cracked, notes);
    }

    public void validateHistoricalCollections(String batchId, List<EggCollectionRequest> proposed) {
        requireLayer(batchId);
        List<com.grantinofarms.poultry.domain.EggLedgerEvent> events = new ArrayList<>(repository.ledgerEvents(batchId));
        for (EggCollectionRequest request : proposed) {
            events.add(new com.grantinofarms.poultry.domain.EggLedgerEvent(
                    request.recordDate(), request.good(), 0));
        }
        try {
            EggInventoryCalculator.validateHistoricalLedger(events);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_HISTORICAL_EGG_BALANCE",
                    "The imported good-egg collections would make a historical egg sale exceed the available good eggs.");
        }
    }

    public List<EggCollectionResponse> collections(String batchId, LocalDate asOf) {
        requireLayer(batchId);
        return repository.findCollections(batchId, asOf);
    }

    @Transactional
    public EggSaleResponse addSale(String batchId, EggSaleRequest request) {
        String farmId = requireActiveLayer(batchId);
        validateDate(batchId, request.recordDate());

        int crateSize = crateSize(farmId);
        BigDecimal crates = request.crates().stripTrailingZeros();
        int soldEggs = toSoldEggs(crates, crateSize);

        long price = request.pricePerCrateMinor();
        long total = calculateSaleTotal(soldEggs, price, crateSize);

        try {
            EggInventoryCalculator.validateHistoricalSale(
                    repository.ledgerEvents(batchId),
                    request.recordDate(),
                    soldEggs
            );
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.CONFLICT, "INSUFFICIENT_GOOD_EGGS", e.getMessage());
        }

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        var customerRecord = customerService.requireForSale(request.customerId(), request.customer());
        String customer = customerRecord.name();
        repository.insertSale(id, batchId, request.recordDate(), customer, customerRecord.id(), soldEggs,
                crateSize, price, total, now);
        salesRepository.insert(
                id, farmId, batchId, customerRecord.id(), request.recordDate(), "EGG",
                crates, "CRATE", price, total, "EGG_SALE", id, now);
        auditRepository.append(farmId, "CREATE", "EGG_SALE", id, customer, null,
                String.format("{\"batchId\":\"%s\",\"recordDate\":\"%s\",\"customer\":\"%s\",\"soldEggs\":%d,\"crateSize\":%d,\"totalMinor\":%d}",
                        batchId, request.recordDate(), customer, soldEggs, crateSize, total), now);
        return new EggSaleResponse(id, batchId, request.recordDate(), customer, crates,
                soldEggs, crateSize, price, total);
    }

    public void validateHistoricalSales(String batchId, List<EggSaleRequest> proposed) {
        String farmId = requireActiveLayer(batchId);
        int crateSize = crateSize(farmId);
        List<com.grantinofarms.poultry.domain.EggLedgerEvent> events =
                new ArrayList<>(repository.ledgerEvents(batchId));
        for (EggSaleRequest request : proposed) {
            validateDate(batchId, request.recordDate());
            int soldEggs = toSoldEggs(request.crates(), crateSize);
            calculateSaleTotal(soldEggs, request.pricePerCrateMinor(), crateSize);
            try {
                EggInventoryCalculator.validateHistoricalSale(events, request.recordDate(), soldEggs);
            } catch (IllegalArgumentException ex) {
                throw new ApiException(HttpStatus.CONFLICT, "INSUFFICIENT_GOOD_EGGS", ex.getMessage());
            }
            events.add(new com.grantinofarms.poultry.domain.EggLedgerEvent(
                    request.recordDate(), 0, soldEggs));
        }
    }

    public List<EggSaleResponse> sales(String batchId, LocalDate asOf) {
        requireLayer(batchId);
        return repository.findSales(batchId, asOf);
    }

    public EggInventoryResponse inventory(String batchId, LocalDate asOf) {
        requireLayer(batchId);
        int goodCollected = repository.goodCollected(batchId, asOf);
        int cracked = repository.crackedCollected(batchId, asOf);
        int goodSold = repository.goodSold(batchId, asOf);
        int remaining = EggInventoryCalculator.goodRemaining(goodCollected, goodSold);
        return new EggInventoryResponse(batchId, goodCollected, cracked, goodSold,
                remaining, EggInventoryCalculator.totalCollected(goodCollected, cracked));
    }

    private int toSoldEggs(BigDecimal crates, int crateSize) {
        BigDecimal eggsDecimal = crates.multiply(BigDecimal.valueOf(crateSize));
        BigDecimal wholeEggs;
        try {
            wholeEggs = eggsDecimal.setScale(0, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EGG_QUANTITY",
                    "Crate quantity must convert to a whole number of eggs for the configured crate size.");
        }
        int soldEggs;
        try {
            soldEggs = wholeEggs.intValueExact();
        } catch (ArithmeticException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EGG_QUANTITY",
                    "Crate quantity exceeds the maximum supported quantity.");
        }
        if (soldEggs <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EGG_QUANTITY",
                    "Egg sale quantity must be greater than zero.");
        }
        return soldEggs;
    }

    private long calculateSaleTotal(int soldEggs, long pricePerCrateMinor, int crateSize) {
        try {
            return BigDecimal.valueOf(soldEggs)
                    .multiply(BigDecimal.valueOf(pricePerCrateMinor))
                    .divide(BigDecimal.valueOf(crateSize), 0, RoundingMode.UNNECESSARY)
                    .longValueExact();
        } catch (ArithmeticException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EGG_PRICE",
                    "This crate price produces a fractional minor-unit sale total.");
        }
    }

    private int crateSize(String farmId) {
        FarmSettingsResponse settings = settingsRepository.find(farmId);
        if (settings == null || settings.defaultCrateSize() == null || settings.defaultCrateSize() <= 0) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "CRATE_SIZE_MISSING",
                    "The farm's default crate size is not configured.");
        }
        return settings.defaultCrateSize();
    }

    private String requireActiveLayer(String batchId) {
        requireLayer(batchId);
        if (!"ACTIVE".equals(repository.batchStatus(batchId))) {
            throw new ApiException(HttpStatus.CONFLICT, "BATCH_NOT_ACTIVE",
                    "Egg records cannot be added to a non-ACTIVE batch.");
        }
        return repository.farmIdForBatch(batchId);
    }

    private void requireLayer(String batchId) {
        if (repository.farmIdForBatch(batchId) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
        if (!"LAYER".equals(repository.batchType(batchId))) {
            throw new ApiException(HttpStatus.CONFLICT, "LAYER_FEATURE_ONLY",
                    "Egg production is only available for LAYER batches.");
        }
    }

    private void validateDate(String batchId, LocalDate date) {
        if (date.isBefore(repository.placementDate(batchId))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EGG_RECORD_DATE",
                    "Egg records cannot be dated before the batch placement date.");
        }
    }

    private String cleanNullable(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
