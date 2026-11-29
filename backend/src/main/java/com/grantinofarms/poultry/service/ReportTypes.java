package com.grantinofarms.poultry.service;

import java.util.List;

/**
 * Single backend source of truth for the report types a signed-in user may submit for Manager Review.
 *
 * <p>The renderer builds the Worker report cards from this list (via the submissions references
 * endpoint) and the submission service rejects anything outside it, so a hand-crafted request cannot
 * create a report type the UI never offered. Submitting a report never writes official farm records;
 * Manager Review and the existing domain merge adapters remain authoritative.
 *
 * <p>Issue #345: today every submitter role may submit every type. Narrowing a role's list is a
 * permission change and needs explicit owner approval, so it is intentionally not done here.
 */
public final class ReportTypes {
    /** Display order for the Worker report cards. */
    public static final List<String> ALL = List.of(
            "DAILY_OPERATIONS", "MORTALITY", "CULLING", "HEALTH_RECORD", "DRUG_TREATMENT",
            "VACCINATION", "EGG_COLLECTION", "WEIGHT_RECORD", "FEED_USAGE", "EXPENSE",
            "BIRD_SALE", "EGG_SALE");

    private ReportTypes() {}

    /** Report types the given role may submit. Unknown or missing roles get an empty list. */
    public static List<String> submittableBy(String role) {
        if ("WORKER".equals(role) || "ADMINISTRATOR".equals(role) || "MANAGER".equals(role)) {
            return ALL;
        }
        return List.of();
    }

    public static boolean canSubmit(String role, String reportType) {
        return reportType != null && submittableBy(role).contains(reportType);
    }
}
