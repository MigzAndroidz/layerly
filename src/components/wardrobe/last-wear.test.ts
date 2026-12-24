import "fake-indexeddb/auto";
import { liveQuery } from "dexie";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { createFragrance, createWearLog, db, deleteWearLog, updateWearLog } from "../../lib/db";
import { lastWear } from "./last-wear";

const midnight = new Date(2027, 0, 1);
const beforeMidnight = new Date(2026, 11, 31, 23, 59);

async function logAt(time: Date) {
  const { id } = await createFragrance({ brand: "House", name: "Iris", volumeMl: 50, concentration: "EDP" });
  return createWearLog({ fragranceId: id, wornAt: time.toISOString(), sprays: 1, period: "SOTN" });
}

beforeEach(async () => {
  await db.wear_logs.clear();
  await db.fragrances.clear();
});
afterAll(() => db.delete());

it("labels local calendar days across midnight and a change of year", async () => {
  const entry = await logAt(beforeMidnight);
  expect(await lastWear(beforeMidnight)).toMatchObject({ log: entry, day: "Today", refreshAt: +midnight });
  expect(await lastWear(midnight)).toMatchObject({ log: entry, day: "Yesterday" });
  expect((await lastWear(new Date(2027, 0, 2))).day).toContain("2026");
});

it("does not call a future entry the last wear, and schedules its boundary", async () => {
  const next = new Date(2027, 0, 1, 0, 10);
  await logAt(new Date(2027, 0, 1, 13));
  const entry = await logAt(next);
  expect(await lastWear(midnight)).toEqual({ log: undefined, day: undefined, refreshAt: +next });
  expect((await lastWear(next)).log).toEqual(entry);
});

it("reacts to backdated additions, time edits and removals by wear time", async () => {
  const report = vi.fn();
  const subscription = liveQuery(() => lastWear(midnight)).subscribe(({ log }) => report(log?.id));
  try {
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(undefined));
    const latest = await logAt(beforeMidnight);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(latest.id));
    const older = await logAt(new Date(2026, 11, 29));
    expect((await lastWear(midnight)).log).toEqual(latest);
    await updateWearLog(older.id, { wornAt: midnight.toISOString() });
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(older.id));
    await deleteWearLog(older.id);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith(latest.id));
  } finally {
    subscription.unsubscribe();
  }
});
