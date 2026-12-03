import { describe, expect, it } from "vitest";
import { buildDailyFeedConsumptionData, getFlockDistributionColor } from "./AnalyticsCharts.jsx";

describe("getFlockDistributionColor", () => {
  it("assigns a distinct color to every ledger entry beyond the old six-color palette", () => {
    const colors = Array.from({ length: 24 }, (_, index) => getFlockDistributionColor(index));

    expect(new Set(colors).size).toBe(colors.length);
  });

  it("returns a valid HSL color for the first slice", () => {
    expect(getFlockDistributionColor(0)).toBe("hsl(0.000 68% 52%)");
  });
});


describe("buildDailyFeedConsumptionData", () => {
  it("returns each day's feed usage instead of a cumulative running total", () => {
    const rows = [
      { date: "2026-12-01", feed: [{ feedTypeId: "layer-mash", quantity: 2 }] },
      { date: "2026-12-02", feed: [{ feedTypeId: "layer-mash", quantity: 3 }] },
      { date: "2026-12-03", feed: [{ feedTypeId: "layer-mash", quantity: 1 }] },
    ];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 2 },
      { date: "2026-12-02", quantity: 3 },
      { date: "2026-12-03", quantity: 1 },
    ]);
  });

  it("aggregates multiple entries for the same feed type and date", () => {
    const rows = [{
      date: "2026-12-01",
      feed: [
        { feedTypeId: "layer-mash", quantity: 2 },
        { feedTypeId: "layer-mash", quantity: 1 },
        { feedTypeId: "broiler-feed", quantity: 5 },
      ],
    }];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 3 },
    ]);
  });

  it("does not combine different feed types or invent dates without usage", () => {
    const rows = [
      { date: "2026-12-01", feed: [{ feedTypeId: "layer-mash", quantity: 2 }] },
      { date: "2026-12-03", feed: [{ feedTypeId: "broiler-feed", quantity: 5 }] },
    ];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 2 },
    ]);
  });
});
