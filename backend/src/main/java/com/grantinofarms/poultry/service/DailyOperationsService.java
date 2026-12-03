package com.grantinofarms.poultry.service;

import com.grantinofarms.poultry.dto.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grantinofarms.poultry.exception.ApiException;
import com.grantinofarms.poultry.repository.AuditRepository;
import com.grantinofarms.poultry.repository.DailyOperationsRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class DailyOperationsService {
    private final DailyOperationsRepository repository;
    private final BirdPopulationService populationService;
    private final AuditRepository auditRepository;
    private final ObjectMapper auditMapper = new ObjectMapper();

    public DailyOperationsService(DailyOperationsRepository repository, BirdPopulationService populationService,
                                  AuditRepository auditRepository) {
        this.repository = repository;
        this.populationService = populationService;
        this.auditRepository = auditRepository;
    }

    @Transactional
    public DailyRecordResponse create(String batchId, DailyRecordRequest request) {
        String farmId = requireActiveBatch(batchId);
        boolean worker = "WORKER".equals(CurrentUserContext.getRole());
        String actorId = worker ? RoleAuthorization.requireAuthenticated() : CurrentUserContext.get();
        LocalDate placement = repository.placementDate(batchId);
        if (worker && !WorkerDayPolicy.today(java.time.Clock.systemUTC()).equals(request.recordDate())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "WORKER_DAY_LOCKED",
                    "Workers can only create or edit records for the current Africa/Lagos farm day.");
        }
        if (request.recordDate().isBefore(placement)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DAILY_RECORD_DATE",
                    "Daily records cannot be dated before the batch placement date.");
        }

        String existingId = repository.dailyRecordId(batchId, request.recordDate());
        String now = java.time.Instant.now().toString();
        boolean created = existingId == null;
        String beforeNotes = created ? null : repository.dailyRecordNotes(existingId);
        List<WaterUsageResponse> beforeWater = created ? List.of() : repository.findWater(existingId);
        String id = created ? UUID.randomUUID().toString() : existingId;
        if (worker && !created && !actorId.equals(repository.dailyRecordCreatedBy(existingId))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "WORKER_RECORD_NOT_OWNED",
                    "Workers can only edit daily records they created.");
        }

        validateWaterEntries(request.waterContainers(), farmId);
        try {
            if (created) {
                repository.insertDailyRecord(id, batchId, request.recordDate(), clean(request.notes()), now, worker ? actorId : null);
            } else {
                // Null means that this form did not edit the field. Never erase another form's data.
                if (request.notes() != null && !request.notes().isBlank()) {
                    repository.updateNotes(id, clean(request.notes()), now);
                }
                if (request.waterContainers() != null) {
                    repository.deleteWater(id);
                }
            }
            if (request.waterContainers() != null) {
                for (WaterContainerEntryRequest entry : request.waterContainers()) {
                    repository.insertWater(UUID.randomUUID().toString(), id,
                            repository.waterSizeId(entry.containerSizeUnits(), farmId),
                            entry.containerCount(), now);
                }
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "DAILY_RECORD_CONCURRENT_UPDATE",
                    "Another save created or changed this day's record at the same time. Reload the day sheet and retry.");
        }

        String afterNotes = repository.dailyRecordNotes(id);
        auditRepository.append(
                farmId, created ? "CREATE" : "UPDATE", "DAILY_RECORD", id,
                clean(request.notes()), created ? null : auditSnapshot(batchId, request.recordDate(), beforeNotes, beforeWater),
                auditSnapshot(batchId, request.recordDate(), afterNotes, repository.findWater(id)), now
        );
        return get(batchId, request.recordDate());
    }

    private String auditSnapshot(String batchId, LocalDate date, String notes, List<WaterUsageResponse> water) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("batchId", batchId);
        snapshot.put("recordDate", date.toString());
        snapshot.put("notes", notes);
        snapshot.put("waterUsage", water);
        try {
            return auditMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize daily record audit snapshot.", exception);
        }
    }

    private void validateWaterEntries(List<WaterContainerEntryRequest> entries, String farmId) {
        if (entries == null) return;
        for (WaterContainerEntryRequest entry : entries) {
            if (!repository.waterSizeBelongsToFarm(entry.containerSizeUnits(), farmId)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_WATER_CONTAINER",
                        "Water container size does not belong to the active farm.");
            }
        }
    }

    public DailyRecordResponse get(String batchId, LocalDate date) {
        requireBatch(batchId);
        if ("WORKER".equals(CurrentUserContext.getRole())
                && !WorkerDayPolicy.today(java.time.Clock.systemUTC()).equals(date)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "WORKER_HISTORY_FORBIDDEN",
                    "Workers can only view records for the current Africa/Lagos farm day.");
        }
        return build(batchId, date);
    }

    public List<DailyRecordResponse> list(String batchId, LocalDate from, LocalDate to) {
        requireBatch(batchId);
        if ("WORKER".equals(CurrentUserContext.getRole())) {
            LocalDate today = WorkerDayPolicy.today(java.time.Clock.systemUTC());
            from = today;
            to = today;
        }
        String timezone = repository.farmTimezoneForBatch(batchId);
        if (timezone == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
        LocalDate effectiveTo = to == null ? LocalDate.now(ZoneId.of(timezone)) : to;
        LocalDate effectiveFrom = from == null ? effectiveTo.minusDays(30) : from;
        if (effectiveFrom.isAfter(effectiveTo)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "The start date cannot be after the end date.");
        }
        List<DailyRecordResponse> result = new ArrayList<>();
        for (String value : repository.recordDates(batchId, effectiveFrom, effectiveTo)) {
            result.add(build(batchId, LocalDate.parse(value)));
        }
        return result;
    }

    private DailyRecordResponse build(String batchId, LocalDate date) {
        var population = populationService.get(batchId, date);
        List<DailyFeedUsageResponse> feed = repository.findFeedUsage(batchId, date);
        List<WaterUsageResponse> water = List.of();
        String dailyId = repository.dailyRecordId(batchId, date);
        if (dailyId != null) water = repository.findWater(dailyId);
        long totalWater = water.stream().mapToLong(WaterUsageResponse::totalUnits).sum();
        int mortality = population.mortality() - populationService.get(batchId, date.minusDays(1)).mortality();
        int culling = population.culling() - populationService.get(batchId, date.minusDays(1)).culling();

        return new DailyRecordResponse(dailyId, batchId, date, population.currentBirds(), mortality, culling,
                feed, water, totalWater, repository.findPopulationEvents(batchId, date), repository.notes(batchId, date));
    }

    private String requireActiveBatch(String batchId) {
        requireBatch(batchId);
        if (!"ACTIVE".equals(repository.batchStatus(batchId))) {
            throw new ApiException(HttpStatus.CONFLICT, "BATCH_NOT_ACTIVE",
                    "Daily records cannot be saved for a non-ACTIVE batch.");
        }
        return repository.farmIdForBatch(batchId);
    }

    private void requireBatch(String batchId) {
        if (repository.farmIdForBatch(batchId) == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BATCH_NOT_FOUND", "Batch not found.");
        }
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
