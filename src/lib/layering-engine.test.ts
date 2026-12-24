import "fake-indexeddb/auto";
import { afterAll, describe, expect, it } from "vitest";
import { createLayeringCombo, db, deleteLayeringCombo } from "./db";
import { recipeKey, recommendLayers } from "./layering-engine";
import {
  CONCENTRATIONS, OCCASIONS, WEATHER, fragranceInputSchema, layeringComboInputSchema,
  type Fragrance, type FragranceInput, type LayeringComboInput,
} from "./schemas";

function bottle(n: number, fields: Partial<FragranceInput> = {}): Fragrance {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...fragranceInputSchema.parse({
      brand: "Lab", name: `Bottle ${n}`, concentration: "EDP", volumeMl: 50, ...fields,
    }),
  };
}

const humid = { weather: "hot_humid", occasion: "casual" } as const;
const evening = { weather: "cool", occasion: "date" } as const;
const wood = bottle(1, { baseNotes: ["Sandalwood"], concentration: "Parfum" });
const flower = bottle(2, { heartNotes: ["Iris"] });
const citrus = bottle(3, { topNotes: ["Bergamot"], concentration: "EDT" });
const ids = (combo: LayeringComboInput) => combo.sprayMap.map((step) => step.fragranceId);

afterAll(() => db.delete());

describe("recommendLayers", () => {
  it("recognizes the same saved recipe on Today and in Layer Lab even after a rename", () => {
    const [original] = recommendLayers([wood, citrus], humid);
    const [renamed] = recommendLayers([citrus, { ...wood, name: "New name" }], humid);
    expect(renamed.name).not.toEqual(original.name);
    expect(recipeKey(renamed)).toEqual(recipeKey(original));
    expect(recipeKey({ ...original, weather: "cold" })).not.toEqual(recipeKey(original));
    expect(recipeKey({ ...original, warnings: ["Possible clash"] })).not.toEqual(recipeKey(original));
    expect(recipeKey({ ...original, occasion: "office" })).not.toEqual(recipeKey(original));
  });

  it("requires at least two distinct bottles with stock", () => {
    expect(recommendLayers([], humid)).toEqual([]);
    expect(recommendLayers([wood, wood, bottle(4, { remainingPct: 0 })], humid)).toEqual([]);
    const matches = recommendLayers([wood, citrus, wood, bottle(4, { remainingPct: 0 })], humid);
    expect(matches.map(ids)).toEqual([[wood.id, citrus.id]]);
  });

  it("enumerates unique pairs and trios in stable application order without mutating the wardrobe", () => {
    const wardrobe = Object.freeze([citrus, flower, wood]);
    const matches = recommendLayers(wardrobe, evening);
    expect(matches).toEqual(recommendLayers([wood, flower, citrus], evening));
    expect(matches.map(ids)).toHaveLength(4);
    expect(new Set(matches.map((combo) => ids(combo).join())).size).toBe(4);
    const trio = matches.find((combo) => combo.sprayMap.length === 3)!;
    expect(ids(trio)).toEqual([wood.id, flower.id, citrus.id]);
    expect(trio.sprayMap).toMatchObject([
      { order: 1, placement: "Nape of neck", sprays: 1 },
      { order: 2, placement: "Left inner elbow", sprays: 1 },
      { order: 3, placement: "Both wrists", sprays: 2 },
    ]);
  });

  it("rewards concentration contrast and breaks strength ties with richer notes first", () => {
    const fresh = bottle(1, { accords: ["Fresh"] });
    const amber = bottle(2, { accords: ["Amber"] });
    const [same] = recommendLayers([fresh, amber], evening);
    const [contrast] = recommendLayers([{ ...fresh, concentration: "EDT" }, amber], evening);
    expect(ids(same)).toEqual([amber.id, fresh.id]);
    expect(contrast.score).toBeGreaterThan(same.score);
  });

  it("explains both shared tags and complementary notes", () => {
    const [plain] = recommendLayers([wood, bottle(2)], evening);
    const [echo] = recommendLayers([wood, bottle(2, { accords: ["SANDALWOOD"] })], evening);
    const [lift] = recommendLayers([wood, citrus], evening);
    expect(echo.score).toBeGreaterThan(plain.score);
    expect(echo.sprayMap[1].rationale).toMatch(/sandalwood/);
    expect(lift.sprayMap[1].rationale).toMatch(/fresh/i);
    expect(lift.warnings).toEqual([]);
  });

  it("adapts scores and dosing to occasion, temperature and seasons", () => {
    const two = [wood, citrus];
    const [date] = recommendLayers(two, evening);
    const [office] = recommendLayers(two, { ...evening, occasion: "office" });
    const [summer] = recommendLayers(two, { ...evening, weather: "hot_humid" });
    const [season] = recommendLayers([wood, { ...citrus, seasons: ["summer"] }], { ...evening, weather: "hot_humid" });
    expect(date.score).toBeGreaterThan(office.score);
    expect(date.score).toBeGreaterThan(summer.score);
    expect(season.score).toBeGreaterThan(summer.score);
    expect(office.sprayMap.every((step) => step.sprays === 1)).toBe(true);
    expect(summer.sprayMap.every((step) => step.sprays === 1)).toBe(true);
  });

  it.each(["sweet", "OUD", "Ambroxan"])("flags competing %s bases, especially in humidity", (tag) => {
    const strong = [bottle(1, { accords: [tag] }), bottle(2, { baseNotes: [tag] })];
    const [warning] = recommendLayers(strong, humid);
    expect(warning.warnings[0]).toContain(tag.toLowerCase());
    expect(warning.warnings[0]).toMatch(/hot, humid/);
    expect(warning.score).toBeLessThan(recommendLayers(strong, evening)[0].score);
    const matches = recommendLayers([...strong, citrus], humid);
    expect(matches[0].warnings).toEqual([]);
    expect(matches.find((combo) => combo.sprayMap.length === 3)?.warnings).toHaveLength(1);
  });

  it("produces valid save inputs for every context, including long multi-byte names", () => {
    const wardrobe = CONCENTRATIONS.map((concentration, n) =>
      bottle(n, { concentration, name: "🌿".repeat(60) }));
    for (const weather of WEATHER) {
      for (const occasion of OCCASIONS) {
        const matches = recommendLayers(wardrobe, { weather, occasion });
        expect(matches).toHaveLength(8);
        for (const match of matches) {
          expect(layeringComboInputSchema.parse(match)).toEqual(match);
          expect(match).toMatchObject({ weather, occasion });
          expect(ids(match).every((id) => wardrobe.some((item) => item.id === id))).toBe(true);
        }
      }
    }
  });

  it("keeps ranked suggestions bounded and context-aware for large wardrobes", () => {
    const collection = Array.from({ length: 100 }, (_, n) => bottle(n, { concentration: "Parfum" }));
    const bright = bottle(101, { concentration: "EDC", accords: ["Citrus"] });
    const matches = recommendLayers([...collection, bright], humid);
    expect(matches).toHaveLength(8);
    expect(ids(matches[0])).toContain(bright.id);
    expect(matches.every((match, i) => !i || match.score <= matches[i - 1].score)).toBe(true);
  });

  it("saves and removes a complete clash recipe without consuming stock", async () => {
    const wardrobe = [wood, bottle(4, { baseNotes: ["Oud"] }), citrus];
    await db.fragrances.bulkAdd(wardrobe);
    const trio = recommendLayers(await db.fragrances.toArray(), humid).find((recipe) => recipe.sprayMap.length === 3)!;
    expect(trio.warnings).toHaveLength(1);
    const saved = await createLayeringCombo(trio);
    expect(await db.layering_combos.get(saved.id)).toMatchObject({ ...trio, fragranceIds: ids(trio) });
    await deleteLayeringCombo(saved.id);
    expect(await db.layering_combos.count()).toBe(0);
    expect(await db.fragrances.bulkGet(wardrobe.map((item) => item.id))).toEqual(wardrobe);
  });
});
