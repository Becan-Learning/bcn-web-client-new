import { describe, expect, it } from "vitest";
import { counterCount, tableCount } from "./table-number";

describe("counting between table numbers", () => {
  it("counts in the new value's grouping and decimals, ending exactly on it", () => {
    const count = tableCount("40,000", "115,000")!;
    expect(count(0)).toBe("40,000");
    expect(count(0.5)).toBe("77,500");
    expect(count(1)).toBe("115,000");
    expect(tableCount("2.5", "10.5")!(0.5)).toBe("6.5");
  });

  it("does not count text or signed numbers in a table cell", () => {
    expect(tableCount("2,000\n1,500", "3,500")).toBeNull();
    expect(tableCount("5", "-5")).toBeNull();
  });
});

describe("counting between counter values", () => {
  it("counts down as well as up, keeping the grouping of the new value", () => {
    const count = counterCount("115,000", "37,500")!;
    expect(count(0)).toBe("115,000");
    expect(count(0.5)).toBe("76,250");
    expect(count(1)).toBe("37,500");
  });

  it("counts through zero and between negative numbers, with the sign in front", () => {
    const across = counterCount("1,000", "-1,000")!;
    expect(across(0)).toBe("1,000");
    expect(across(0.25)).toBe("500");
    expect(across(0.5)).toBe("0");
    expect(across(0.75)).toBe("-500");
    expect(across(1)).toBe("-1,000");
    expect(counterCount("-100", "-300")!(0.5)).toBe("-200");
    expect(counterCount("-0.5", "0.50")!(0.25)).toBe("-0.25");
  });

  it("never shows a minus sign on a zero", () => {
    expect(counterCount("-2", "2")!(0.5)).toBe("0");
    expect(counterCount("-0.004", "0")!(0.1)).toBe("0");
  });

  it("does not count what is not a number", () => {
    expect(counterCount("40,000", "قيمة")).toBeNull();
    expect(counterCount("--1", "2")).toBeNull();
  });
});
