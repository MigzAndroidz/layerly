import { expect, it } from "vitest";
import type { Fragrance, WearLog } from "./schemas";
import {
  chartSummary,
  wardrobeByBrand,
  wardrobeByFill,
  wearsOverTime,
  wearsPerBottle,
  wearsPerMonth,
} from "./chart-data";

function bottle(partial: Partial<Fragrance> & Pick<Fragrance, "id" | "brand" | "name" | "remainingPct">): Fragrance {
  return {
    concentration: "EDP",
    isClone: false,
    inspiredBy: "",
    volumeMl: 50,
    batchCode: "",
    topNotes: [],
    heartNotes: [],
    baseNotes: [],
    accords: [],
    seasons: [],
    maturationNotes: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

function wear(partial: Partial<WearLog> & Pick<WearLog, "id" | "fragranceId" | "wornAt">): WearLog {
  return {
    period: "SOTD",
    sprays: 3,
    deductedMl: 0,
    createdAt: partial.wornAt,
    updatedAt: partial.wornAt,
    ...partial,
  };
}

const bottles = [
  bottle({ id: "11111111-1111-4111-8111-111111111111", brand: "Creed", name: "Aventus", remainingPct: 82 }),
  bottle({ id: "22222222-2222-4222-8222-222222222222", brand: "Creed", name: "Green Irish Tweed", remainingPct: 40 }),
  bottle({ id: "33333333-3333-4333-8333-333333333333", brand: "Dior", name: "Sauvage", remainingPct: 12 }),
  bottle({ id: "44444444-4444-4444-8444-444444444444", brand: "Chanel", name: "Bleu", remainingPct: 0 }),
];

const logs = [
  wear({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", fragranceId: bottles[0].id, wornAt: new Date(2026, 0, 2, 9).toISOString() }),
  wear({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", fragranceId: bottles[0].id, wornAt: new Date(2026, 0, 3, 21).toISOString(), period: "SOTN" }),
  wear({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", fragranceId: bottles[2].id, wornAt: new Date(2026, 0, 10, 8).toISOString() }),
];

const monthlyLogs = [
  ...logs,
  wear({ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", fragranceId: bottles[2].id, wornAt: new Date(2026, 1, 1, 8).toISOString() }),
];

it("maps wears to bottles and months, filling empty months", () => {
  expect(wearsPerBottle(logs, bottles)).toEqual([
    { key: bottles[0].id, label: "Aventus", value: 2 },
    { key: bottles[2].id, label: "Sauvage", value: 1 },
  ]);
  expect(wearsPerMonth(monthlyLogs).map(({ key, value }) => ({ key, value }))).toEqual([
    { key: "2026-01", value: 3 },
    { key: "2026-02", value: 1 },
  ]);
});

it("maps wardrobe bottles by brand and fill bucket", () => {
  expect(wardrobeByBrand(bottles)).toEqual([
    { key: "Creed", label: "Creed", value: 2 },
    { key: "Chanel", label: "Chanel", value: 1 },
    { key: "Dior", label: "Dior", value: 1 },
  ]);
  expect(wardrobeByFill(bottles)).toEqual([
    { key: "full", label: "Full (75–100%)", value: 1 },
    { key: "half", label: "Half (25–74%)", value: 1 },
    { key: "low", label: "Low (1–24%)", value: 1 },
    { key: "empty", label: "Empty (0%)", value: 1 },
  ]);
});

it("builds a continuous wears-over-time series and a readable summary", () => {
  const series = wearsOverTime(logs);
  expect(series[0]?.key).toBe("2026-01-02");
  expect(series.at(-1)?.key).toBe("2026-01-10");
  expect(series.reduce((sum, slice) => sum + slice.value, 0)).toBe(3);
  expect(series.some((slice) => slice.value === 0)).toBe(true);
  expect(chartSummary("Wears per bottle", wearsPerBottle(logs, bottles), "wears"))
    .toBe("Wears per bottle: Aventus 2 wears, Sauvage 1 wear.");
});
