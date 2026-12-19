package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.domain.BirdPopulationEvent;
import com.grantinofarms.poultry.domain.PricingCalculator;
import com.grantinofarms.poultry.dto.PricingResponse;
import com.grantinofarms.poultry.dto.PricingSettingsRequest;
import com.grantinofarms.poultry.dto.PricingSettingsResponse;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Service
public class PricingService {
    private final PricingRepository pricingRepository;
    private final BatchRepository batchRepository;
    private final FarmRepository farmRepository;
    private final BirdCostRepository costRepository;
    private final BirdPopulationRepository populationRepository;
    private final AuditRepository auditRepository;

    public PricingService(PricingRepository pricingRepository,
                          BatchRepository batchRepository,
                          FarmRepository farmRepository,
                          BirdCostRepository costRepository,
                          BirdPopulationRepository populationRepository,
                          AuditRepository auditRepository) {
        this.pricingRepository = pricingRepository;
        this.batchRepository = batchRepository;
        this.farmRepository = farmRepository;
        this.costRepository = costRepository;
        this.populationRepository = populationRepository;
        this.auditRepository = auditRepository;
    }

    public PricingSettingsResponse settings() {
        return pricingRepository.settings(requireFarmId());
    }

    @Transactional
    public PricingSettingsResponse updateSettings(PricingSettingsRequest request) {
        String farmId = requireFarmId();
        PricingSettingsResponse old = pricingRepository.settings(farmId);
        BigDecimal target = request.targetMarginPercent();
        String now = Instant.now().toString();

        if (!java.util.Objects.equals(target, old.targetMarginPercent())) {
            pricingRepository.updateTarget(farmId, target, now);
            pricingRepository.insertHistory(
                    UUID.randomUUID().toString(), farmId, now, "TARGET_SET",
                    old.targetMarginPercent(), target,
                    old.workingMarginPercent(), old.workingMarginPercent(),
                    "Pricing target changed", "PRICING_SETTINGS", farmId
            );
            auditRepository.append(
                    farmId, "UPDATE", "PRICING_SETTINGS", farmId,
                    "Pricing target changed", null,
                    String.format("{\"targetMarginPercent\":%s}",
                            target == null ? "null" : target.toPlainString()),
                    now
            );
        }
        return pricingRepository.settings(farmId);
    }

    public PricingResponse price(String batchId, int quantity, LocalDate asOf) {
        var batch = requireBroiler(batchId);
        if (quantity <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PRICING_QUANTITY", "Quantity must be positive.");
        }
        LocalDate effective = asOf == null ? LocalDate.now() : asOf;
        Long actualCost = actualCost(batchId, quantity, effective);
        if (actualCost == null) {
            throw new ApiException(HttpStatus.CONFLICT, "BIRD_COST_UNRECORDED",
                    "Pricing is unavailable because this batch has no recorded original purchase cost.");
        }
        PricingSettingsResponse settings = pricingRepository.settings(batch.farmId());

        Long targetPrice = settings.targetMarginPercent() == null
                ? null
                : PricingCalculator.pricePerUnitForMargin(actualCost, quantity, settings.targetMarginPercent());
        Long workingPrice = settings.workingMarginPercent() == null
                ? null
                : PricingCalculator.pricePerUnitForMargin(actualCost, quantity, settings.workingMarginPercent());

        return new PricingResponse(batchId, effective, quantity, actualCost,
                settings.targetMarginPercent(), settings.workingMarginPercent(),
                targetPrice, workingPrice);
    }

    public boolean requiresBelowTargetConfirmation(String batchId, int quantity,
                                                   long salePricePerBirdMinor, LocalDate date) {
        var batch = requireBroiler(batchId);
        PricingSettingsResponse settings = pricingRepository.settings(batch.farmId());
        BigDecimal actualMargin = marginForSale(batchId, quantity, salePricePerBirdMinor, date);
        return actualMargin != null
                && PricingCalculator.isBelowTarget(actualMargin, settings.targetMarginPercent());
    }

    public BigDecimal marginForSale(String batchId, int quantity, long salePricePerBirdMinor, LocalDate date) {
        Long cost = actualCost(batchId, quantity, date);
        if (cost == null) return null;
        long revenue = Math.multiplyExact(quantity, salePricePerBirdMinor);
        return PricingCalculator.marginPercent(revenue, cost);
    }

    @Transactional
    public void recordSaleMargin(String batchId, int quantity, long salePricePerBirdMinor,
                                 LocalDate date, String saleId, boolean confirmedBelowTarget) {
        var batch = requireBroiler(batchId);
        PricingSettingsResponse settings = pricingRepository.settings(batch.farmId());
        BigDecimal actualMargin = marginForSale(batchId, quantity, salePricePerBirdMinor, date);
        if (actualMargin == null) return;

        if (PricingCalculator.isBelowTarget(actualMargin, settings.targetMarginPercent())
                && !confirmedBelowTarget) {
            throw new ApiException(HttpStatus.CONFLICT, "BELOW_TARGET_CONFIRMATION_REQUIRED",
                    "This sale is below the configured target margin. Confirmation is required.");
        }

        boolean saleBeatsTarget = settings.targetMarginPercent() == null
                || actualMargin.compareTo(settings.targetMarginPercent()) >= 0;
        BigDecimal newWorking = saleBeatsTarget
                ? PricingCalculator.raiseWorkingMargin(settings.workingMarginPercent(), actualMargin)
                : settings.workingMarginPercent();

        if (!java.util.Objects.equals(settings.workingMarginPercent(), newWorking)) {
            String now = Instant.now().toString();
            pricingRepository.updateWorking(batch.farmId(), newWorking, now);
            pricingRepository.insertHistory(
                    UUID.randomUUID().toString(), batch.farmId(), now, "WORKING_UPDATED",
                    settings.targetMarginPercent(), settings.targetMarginPercent(),
                    settings.workingMarginPercent(), newWorking,
                    "Working margin increased from actual sale margin",
                    "BIRD_SALE", saleId
            );
            auditRepository.append(
                    batch.farmId(), "UPDATE", "PRICING_MARGIN", saleId,
                    "Working margin updated from actual sale", null,
                    String.format("{\"oldWorkingMarginPercent\":%s,\"newWorkingMarginPercent\":%s,\"actualMarginPercent\":%s}",
                            settings.workingMarginPercent(), newWorking, actualMargin),
                    now
            );
        }

        if (confirmedBelowTarget) {
            String now = Instant.now().toString();
            auditRepository.append(
                    batch.farmId(), "CONFIRM", "PRICING_MARGIN", saleId,
                    "Below-target sale confirmed", null,
                    String.format("{\"targetMarginPercent\":%s,\"actualMarginPercent\":%s}",
                            settings.targetMarginPercent(), actualMargin),
                    now
            );
        }
    }

    private Long actualCost(String batchId, int quantity, LocalDate date) {
        requireBroiler(batchId);
        Long initialCost = costRepository.initialCost(batchId);
        if (initialCost == null) return null;
        try {
            BirdPopulationEvent proposed = new BirdPopulationEvent(
                    date, "SOLD", quantity
            );
            return com.grantinofarms.poultry.domain.BirdCostCalculator.costForReduction(
                    populationRepository.initialBirds(batchId),
                    initialCost,
                    populationRepository.findEvents(batchId),
                    costRepository.findEvents(batchId),
                    proposed
            );
        } catch (IllegalArgumentException | ArithmeticException e) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_PRICING_COST", e.getMessage());
        }
    }

    private com.grantinofarms.poultry.dto.BatchResponse requireBroiler(String batchId) {
        var batch = batchRepository.findById(batchId);
        if (batch == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
        if (!"BROILER".equals(batch.type()) && !"TURKEY".equals(batch.type())) {
            throw new ApiException(HttpStatus.CONFLICT, "MEAT_PRODUCTION_ONLY",
                    "Pricing is currently available for BROILER and TURKEY batches.");
        }
        return batch;
    }

    private String requireFarmId() {
        var farm = farmRepository.findActive();
        if (farm == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "FARM_NOT_FOUND", "No active farm exists.");
        }
        return farm.id();
    }
}
