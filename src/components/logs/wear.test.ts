import "fake-indexeddb/auto";
import { afterAll, expect, it } from "vitest";
import { createFragrance, createWearLog, db, deleteWearLog, updateWearLog } from "../../lib/db";
import { parseQuickLog } from "../../lib/quick-parser";
import { wearLogInputSchema } from "../../lib/schemas";
import { formatMl, localMinute, wearTimestamp } from "./wear";

afterAll(() => db.delete());

it("keeps local midnight on the right day and preserves seconds on an unrelated edit", () => {
  const original = new Date(2026, 6, 15, 0, 1, 35, 567).toISOString();
  expect(localMinute(original)).toBe("2026-07-15T00:01");
  expect(wearTimestamp("2026-07-15T00:01", original)).toBe(original);
  expect(wearTimestamp("2026-01-02T23:59", original)).toBe(new Date(2026, 0, 2, 23, 59).toISOString());
  expect(wearTimestamp("", original)).toBeUndefined();
  expect(wearTimestamp("2026-02-30T04:00", original)).toBeUndefined();
});

it("shows a clamped deduction without floating point noise", () => {
  expect(formatMl(0.14 * 3)).toBe("0.42 ml");
  expect(formatMl(0.0005)).toBe("<0.001 ml");
  expect(formatMl(0)).toBe("0 ml");
});

it("saves reviewed quick entries in local-time order and deducts only on explicit creation", async () => {
  const bottle = await createFragrance({
    name: "Aventus", brand: "Creed", concentration: "EDP", volumeMl: 50, remainingPct: 1,
  });
  const { draft } = parseQuickLog("Aventus 4 sprays hot SOTD", [bottle]);
  const day = wearLogInputSchema.parse({ ...draft, wornAt: new Date(2026, 6, 15, 9).toISOString() });
  const morning = await createWearLog(day);
  expect(morning.deductedMl).toBe(0);
  expect((await db.fragrances.get(bottle.id))?.remainingPct).toBe(1);
  const evening = await createWearLog({
    ...day, period: "SOTN", wornAt: new Date(2026, 6, 15, 22).toISOString(), mlPerSpray: 0.15,
  });
  expect(evening.deductedMl).toBe(0.5);
  expect(await db.wear_logs.orderBy("wornAt").reverse().primaryKeys()).toEqual([evening.id, morning.id]);
  const edited = await updateWearLog(evening.id, { sprays: 1, weather: undefined, rating: 5, longevityHours: 0 });
  expect(edited).toMatchObject({ sprays: 1, weather: undefined, rating: 5, longevityHours: 0, deductedMl: 0.5 });
  await deleteWearLog(evening.id);
  expect((await db.fragrances.get(bottle.id))?.remainingPct).toBe(0);
});
