import { describe, expect, it } from "../../__tests__/jestLike.ts";
import { isBookNumber, normaliseBook, remember, skipUsed, suggestOffline } from "../bookNumbersCore.ts";

describe("book numbers on the phone", () => {
  it("reads O as zero, upper-cases and pads", () => {
    expect(normaliseBook("ao63/26")).toBe("A063/26");
    expect(normaliseBook("B8O2\\26")).toBe("B802/26");
    expect(normaliseBook("A63/26")).toBe("A063/26");
    expect(isBookNumber("A063/26")).toBe(true);
    expect(isBookNumber("ELLA")).toBe(false);
  });
  it("suggests the next number per letter and birth year with no signal", () => {
    const hw = remember({}, ["A062/26", "A010/26", "B037/26", "A099/25"]);
    expect(suggestOffline(hw, "Female", "2026-11-30", 1)).toEqual(["A063/26"]);
    expect(suggestOffline(hw, "Male", "2026-11-30", 1)).toEqual(["B038/26"]);
    expect(suggestOffline(hw, "Female", "2025-01-02", 1)).toEqual(["A100/25"]);
    expect(suggestOffline({}, "Female", "2024-05-05", 1)).toEqual(["A001/24"]);
  });
  it("gives twins consecutive numbers and flips the letter with the sex", () => {
    const hw = remember({}, ["A062/26"]);
    expect(suggestOffline(hw, "Female", "2026-11-30", 2)).toEqual(["A063/26", "A064/26"]);
    expect(suggestOffline(hw, "Male", "2026-11-30", 1)[0].startsWith("B")).toBe(true);
  });
  it("skips numbers already on the form", () => {
    expect(skipUsed(["A063/26", "A064/26"], ["a063/26"])).toEqual(["A064/26"]);
  });
});
