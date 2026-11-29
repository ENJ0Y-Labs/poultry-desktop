import { describe, expect, it } from "vitest";
import { calculateBirdSaleTotalMinor, parseNairaToKobo } from "./moneyInput.js";

describe("parseNairaToKobo", () => {
  it.each([
    ["1", 100],
    ["125", 12500],
    ["12.3", 1230],
    ["12.34", 1234],
    ["0004.05", 405],
  ])("converts naira string %s to integer kobo", (input, expected) => {
    expect(parseNairaToKobo(input)).toBe(expected);
    expect(Number.isInteger(parseNairaToKobo(input))).toBe(true);
  });

  it("allows zero only when the caller explicitly permits it", () => {
    expect(parseNairaToKobo("0", { allowZero: true })).toBe(0);
    expect(() => parseNairaToKobo("0")).toThrow(/greater than/);
  });

  it.each(["", " ", "-1", "1.234", "1,000", "NaN", "1.", ".50"])(
    "rejects invalid money string %s",
    input => expect(() => parseNairaToKobo(input)).toThrow(),
  );

  it("rejects values outside the safe integer range", () => {
    expect(() => parseNairaToKobo("100000000000000")).toThrow(/too large/);
  });
});

describe("calculateBirdSaleTotalMinor", () => {
  it("calculates the full sale amount using integer kobo", () => {
    expect(calculateBirdSaleTotalMinor("3", "125.50")).toBe(37650);
  });

  it.each(["", "0", "-2", "1.5", "9007199254740992"])(
    "does not calculate a total for invalid bird quantity %s",
    quantity => expect(calculateBirdSaleTotalMinor(quantity, "100")).toBeNull(),
  );

  it("rejects totals outside the safe integer range", () => {
    expect(() => calculateBirdSaleTotalMinor("100000000", "100000000"))
      .toThrow(/too large to calculate safely/);
  });

  it("rejects an invalid per-bird price", () => {
    expect(() => calculateBirdSaleTotalMinor("2", "invalid")).toThrow(/valid naira amount/);
  });
});
