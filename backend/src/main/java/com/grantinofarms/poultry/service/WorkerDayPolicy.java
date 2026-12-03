package com.grantinofarms.poultry.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

/** Server-owned farm-local day policy for Worker write access. */
public final class WorkerDayPolicy {
    public static final ZoneId FARM_ZONE = ZoneId.of("Africa/Lagos");

    private WorkerDayPolicy() {}

    public static LocalDate today(Clock clock) {
        return LocalDate.now(clock.withZone(FARM_ZONE));
    }
}
