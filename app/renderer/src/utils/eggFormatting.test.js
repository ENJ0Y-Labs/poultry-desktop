import { describe, expect, it } from "vitest";
import { combineEggQuantity, formatEggQuantity, restoreEggCollectionDraft, splitEggQuantity } from "./eggFormatting.js";

describe("splitEggQuantity", () => {
  it("splits individual eggs using the configured crate size", () => {
    expect(splitEggQuantity(68, 30)).toEqual({ crates: "2", loose: "8" });
  });

  it("supports quantities below one crate and exact crate multiples", () => {
    expect(splitEggQuantity(8, 30)).toEqual({ crates: "0", loose: "8" });
    expect(splitEggQuantity(60, 30)).toEqual({ crates: "2", loose: "0" });
  });
});

describe("restoreEggCollectionDraft", () => {
  it("converts a saved raw-egg draft to crates and loose eggs", () => {
    expect(restoreEggCollectionDraft({ good: "68", cracked: "31", notes: "saved" }, 30)).toMatchObject({
      goodCrates: "2", goodLoose: "8", crackedCrates: "1", crackedLoose: "1", notes: "saved",
    });
  });

  it("leaves drafts already using crate and loose fields unchanged", () => {
    const draft = { goodCrates: "1", goodLoose: "2", crackedCrates: "0", crackedLoose: "3" };
    expect(restoreEggCollectionDraft(draft, 30)).toBe(draft);
  });
});

describe("combineEggQuantity", () => {
  it("converts crates and loose eggs into individual eggs", () => {
    expect(combineEggQuantity("2", "8", 30)).toBe(68);
    expect(combineEggQuantity("1", "0", 24)).toBe(24);
  });

  it("rejects loose eggs that should have been entered as a crate", () => {
    expect(() => combineEggQuantity("1", "30", 30)).toThrow(/fewer than 30/);
  });

  it("rejects negative, fractional, missing, and oversized quantities", () => {
    for (const [crates, loose] of [["-1", "0"], ["1.5", "0"], ["1", "-1"], ["", "2"]]) {
      expect(() => combineEggQuantity(crates, loose, 30)).toThrow();
    }
    expect(() => combineEggQuantity("71582789", "0", 30)).toThrow(/maximum supported/);
  });
});

describe("formatEggQuantity", () => {
  it("formats a crate total with a remainder", () => {
    expect(formatEggQuantity(921, 30)).toBe("30 crates / 21 loose eggs");
  });

  it("shows crates only when there is no remainder", () => {
    expect(formatEggQuantity(900, 30)).toBe("30 crates / 0 loose eggs");
  });

  it("shows individual eggs below one crate", () => {
    expect(formatEggQuantity(12, 30)).toBe("0 crates / 12 loose eggs");
  });

  it("uses singular labels", () => {
    expect(formatEggQuantity(31, 30)).toBe("1 crate / 1 loose egg");
    expect(formatEggQuantity(1, 30)).toBe("0 crates / 1 loose egg");
  });

  it("shows zero clearly", () => {
    expect(formatEggQuantity(0, 30)).toBe("0 crates / 0 loose eggs");
  });

  it("uses the farm's configured crate size rather than assuming 30", () => {
    expect(formatEggQuantity(25, 12)).toBe("2 crates / 1 loose egg");
  });

  it("falls back to individual eggs when the crate size is unavailable", () => {
    expect(formatEggQuantity(31, null)).toBe("1 crate / 1 loose egg");
    expect(formatEggQuantity(31, 0)).toBe("31 eggs");
  });

  it("does not format missing or invalid egg totals as zero", () => {
    expect(formatEggQuantity(null, 30)).toBe("—");
    expect(formatEggQuantity(Number.NaN, 30)).toBe("—");
    expect(formatEggQuantity(-1, 30)).toBe("—");
  });
});
