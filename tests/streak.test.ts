import { describe, expect, it } from "vitest";
import { localDayISO } from "@/lib/dates";
import { calcStreak } from "@/lib/streak";

function dayMinus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDayISO(date);
}

describe("calcStreak", () => {
  it("is 0 with no activity", () => {
    expect(calcStreak([])).toBe(0);
  });

  it("counts consecutive days ending today", () => {
    expect(calcStreak([dayMinus(0), dayMinus(1), dayMinus(2)])).toBe(3);
  });

  it("counts today-less runs from yesterday (grace period)", () => {
    expect(calcStreak([dayMinus(1), dayMinus(2)])).toBe(2);
  });

  it("breaks on gaps", () => {
    expect(calcStreak([dayMinus(0), dayMinus(2), dayMinus(3)])).toBe(1);
  });

  it("is not fooled by duplicate days or out-of-order input", () => {
    expect(calcStreak([dayMinus(2), dayMinus(0), dayMinus(1), dayMinus(1)])).toBe(3);
  });
});
