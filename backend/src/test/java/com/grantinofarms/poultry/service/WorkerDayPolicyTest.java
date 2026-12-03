package com.grantinofarms.poultry.service;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class WorkerDayPolicyTest {
    @Test
    void usesLagosCalendarDateBeforeLagosMidnight() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-03T22:59:59Z"), ZoneOffset.UTC);
        assertThat(WorkerDayPolicy.today(clock)).isEqualTo(LocalDate.of(2026, 12, 3));
    }

    @Test
    void advancesAtLagosMidnightEvenWhenUtcDateHasNotChanged() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-03T23:00:00Z"), ZoneOffset.UTC);
        assertThat(WorkerDayPolicy.today(clock)).isEqualTo(LocalDate.of(2026, 12, 4));
    }

    @Test
    void ignoresMachineClockZone() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-03T23:30:00Z"), ZoneOffset.ofHours(-8));
        assertThat(WorkerDayPolicy.today(clock)).isEqualTo(LocalDate.of(2026, 12, 4));
    }
}
