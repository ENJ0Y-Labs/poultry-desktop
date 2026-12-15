package com.grantinofarms.poultry;

import com.grantinofarms.poultry.service.FinancialCalculationService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FinancialCalculationPositionTest {

    private final FinancialCalculationService financials =
            new FinancialCalculationService(null, null, null);

    @Test
    void completeCostsAndRevenueProduceProfit() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(10_000L, 10_000L, true, 0), 15_000L);
        assertThat(position.profitMinor()).isEqualTo(5_000L);
        assertThat(position.minimumLossMinor()).isNull();
    }

    @Test
    void completeCostsAboveRevenueProduceLoss() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(15_000L, 15_000L, true, 0), 10_000L);
        assertThat(position.profitMinor()).isEqualTo(-5_000L);
        assertThat(position.minimumLossMinor()).isNull();
    }

    @Test
    void incompleteCostsAboveRevenueProduceMinimumLoss() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(null, 23_460_000L, false, 0), 12_000_000L);
        assertThat(position.profitMinor()).isNull();
        assertThat(position.minimumLossMinor()).isEqualTo(11_460_000L);
    }

    @Test
    void incompleteCostsBelowRevenueNeverProduceConfirmedProfit() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(null, 10_000L, false, 0), 20_000L);
        assertThat(position.profitMinor()).isNull();
        assertThat(position.minimumLossMinor()).isNull();
    }

    @Test
    void completeZeroCostsRemainAKnownZeroAndProduceRevenueAsProfit() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(0L, 0L, true, 0), 12_000L);
        assertThat(position.profitMinor()).isEqualTo(12_000L);
        assertThat(position.minimumLossMinor()).isNull();
    }

    @Test
    void zeroKnownCostsAreNotMistakenForUnknownRevenueOrLoss() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(null, 0L, false, 0), 0L);
        assertThat(position.profitMinor()).isNull();
        assertThat(position.minimumLossMinor()).isNull();
    }

    @Test
    void unknownRevenueDoesNotProduceMinimumLoss() {
        var position = financials.position(new FinancialCalculationService.FinancialSummary(null, 23_460_000L, false, 0), null);
        assertThat(position.profitMinor()).isNull();
        assertThat(position.minimumLossMinor()).isNull();
        assertThat(position.revenueComplete()).isFalse();
    }
}
