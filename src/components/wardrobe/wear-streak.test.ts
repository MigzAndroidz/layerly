import "fake-indexeddb/auto";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createFragrance, createWearLog, db } from "../../lib/db";
import { streaksFromWears, wearStreak } from "./wear-streak";

const today = new Date(2026, 11, 31, 15, 0);
const yesterday = new Date(2026, 11, 30, 21, 0);
const twoDaysAgo = new Date(2026, 11, 29, 9, 0);
const threeDaysAgo = new Date(2026, 11, 28, 18, 0);
const fourDaysAgo = new Date(2026, 11, 27, 12, 0);

async function logAt(time: Date) {
  const existing = await db.fragrances.toCollection().first();
  const fragranceId = existing?.id
    ?? (await createFragrance({ brand: "House", name: "Iris", volumeMl: 50, concentration: "EDP" })).id;
  return createWearLog({ fragranceId, wornAt: time.toISOString(), sprays: 1, period: "SOTN" });
}

beforeEach(async () => {
  await db.wear_logs.clear();
  await db.fragrances.clear();
});
afterAll(() => db.delete());

it("returns a zero streak when there are no wears", async () => {
  expect(streaksFromWears([], today)).toEqual({ current: 0, longest: 0 });
  expect(await wearStreak(today)).toMatchObject({ current: 0, longest: 0 });
});

it("counts a wear today as a one-day streak", async () => {
  await logAt(today);
  expect(streaksFromWears([today.toISOString()], today)).toEqual({ current: 1, longest: 1 });
  expect(await wearStreak(today)).toMatchObject({ current: 1, longest: 1 });
});

it("keeps the streak when the last wear was yesterday only", async () => {
  await logAt(yesterday);
  expect(streaksFromWears([yesterday.toISOString()], today)).toEqual({ current: 1, longest: 1 });
  expect(await wearStreak(today)).toMatchObject({ current: 1, longest: 1 });
});

it("resets the current streak after a gap", async () => {
  await logAt(threeDaysAgo);
  await logAt(twoDaysAgo);
  expect(streaksFromWears([threeDaysAgo.toISOString(), twoDaysAgo.toISOString()], today))
    .toEqual({ current: 0, longest: 2 });
  expect(await wearStreak(today)).toMatchObject({ current: 0, longest: 2 });
});

it("counts a streak that includes today", async () => {
  await logAt(threeDaysAgo);
  await logAt(twoDaysAgo);
  await logAt(yesterday);
  await logAt(today);
  await logAt(new Date(2026, 11, 31, 8, 0));
  const wornAt = [threeDaysAgo, twoDaysAgo, yesterday, today].map((time) => time.toISOString());
  expect(streaksFromWears(wornAt, today)).toEqual({ current: 4, longest: 4 });
  expect(await wearStreak(today)).toMatchObject({ current: 4, longest: 4 });
});

it("keeps the longest past run after the current streak breaks", async () => {
  await logAt(fourDaysAgo);
  await logAt(threeDaysAgo);
  await logAt(twoDaysAgo);
  await logAt(today);
  expect(await wearStreak(today)).toMatchObject({ current: 1, longest: 3 });
});

it("ignores future-dated wears until they become current", async () => {
  const midnight = new Date(2027, 0, 1);
  await logAt(new Date(2027, 0, 1, 10, 0));
  expect(await wearStreak(today)).toMatchObject({ current: 0, longest: 0, refreshAt: +midnight });
});
