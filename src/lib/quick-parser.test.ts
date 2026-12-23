import { describe, expect, it } from "vitest";
import { parseQuickLog } from "./quick-parser";

const aventus = { id: "a", name: "Aventus", brand: "Creed", concentration: "EDP" } as const;
const cologne = { ...aventus, id: "b", name: "Aventus Cologne" };
const cool = { ...aventus, id: "c", name: "Cool Water", brand: "Davidoff", concentration: "EDT" } as const;
const bottles = [aventus, cologne, cool];

describe("quick wear parser", () => {
  it("prefers the exact name to a flanker and returns no inventory instructions", () => {
    expect(parseQuickLog("Aventus 4 sprays hot", bottles)).toEqual({
      draft: { fragranceId: "a", sprays: 4, weather: "hot_humid" },
      candidates: ["a"], errors: [],
    });
  });

  it("recognizes a sentence with a brand, tags and performance", () => {
    expect(parseQuickLog("I wore two sprays of CREED Aventus Cologne to work this morning, hot & dry. Lasted 7.5h, 4/5", bottles).draft)
      .toEqual({
        fragranceId: "b", sprays: 2, period: "SOTD", weather: "hot_dry",
        occasion: "office", longevityHours: 7.5, rating: 4,
      });
    expect(parseQuickLog("sotn, AVENtus 3x rainy night out", bottles).draft)
      .toEqual({ fragranceId: "a", sprays: 3, period: "SOTN", weather: "rainy", occasion: "night_out" });
  });

  it("protects tag words in names and handles accents, punctuation and numbers", () => {
    const shelf = [...bottles, { ...aventus, id: "d", name: "Été N° 5" }];
    expect(parseQuickLog("Cool Water by Davidoff 1 spray gym", shelf).draft)
      .toEqual({ fragranceId: "c", sprays: 1, occasion: "gym" });
    expect(parseQuickLog("Ete N 5 3 spritzes date night", shelf).draft)
      .toEqual({ fragranceId: "d", sprays: 3, occasion: "date", period: "SOTN" });
  });

  it("offers partial matches and distinguishes duplicate names by brand or strength", () => {
    expect(parseQuickLog("david 2 sprays", bottles).draft.fragranceId).toBe("c");
    expect(parseQuickLog("aven 3 sprays", bottles)).toMatchObject({
      draft: { sprays: 3 }, candidates: ["a", "b"],
    });
    const shelf = [aventus, { ...aventus, id: "e", brand: "Other", concentration: "EDT" } as const];
    const ambiguous = parseQuickLog("Aventus", shelf);
    expect(ambiguous.candidates).toEqual(["a", "e"]);
    expect(ambiguous.draft.fragranceId).toBeUndefined();
    expect(parseQuickLog("Aventus EDT", shelf).draft.fragranceId).toBe("e");
    expect(parseQuickLog("Creed Aventus", shelf).draft.fragranceId).toBe("a");
  });

  it("keeps structured details without inventing a match", () => {
    for (const input of ["", "4 sprays hot", "Aventus Absolu", "rent", "Missing at work"]) {
      expect(parseQuickLog(input, [aventus]).candidates).toEqual([]);
    }
    expect(parseQuickLog("Aventus 1 spray tonight formal", []).draft)
      .toEqual({ sprays: 1, period: "SOTN", occasion: "formal" });
  });

  it("does not silently clamp invalid measurements", () => {
    for (const value of ["-1", "0", "1.2", "101"]) {
      const parsed = parseQuickLog(`Aventus ${value} sprays 169h 6 stars`, bottles);
      expect(parsed.errors).toHaveLength(3);
      expect(parsed.draft).toEqual({ fragranceId: "a" });
    }
  });
});
