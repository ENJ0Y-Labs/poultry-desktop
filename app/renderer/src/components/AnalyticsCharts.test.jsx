import { describe, expect, it } from "vitest";
import { getFlockDistributionColor } from "./AnalyticsCharts.jsx";

describe("getFlockDistributionColor", () => {
  it("assigns a distinct color to every ledger entry beyond the old six-color palette", () => {
    const colors = Array.from({ length: 24 }, (_, index) => getFlockDistributionColor(index));

    expect(new Set(colors).size).toBe(colors.length);
  });

  it("returns a valid HSL color for the first slice", () => {
    expect(getFlockDistributionColor(0)).toBe("hsl(0.000 68% 52%)");
  });
});
