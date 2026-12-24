import "fake-indexeddb/auto";
import { afterAll, expect, it } from "vitest";
import { addMaturationNote, createFragrance, db, updateFragrance } from "../../lib/db";
import { fragranceSchema } from "../../lib/schemas";
import { initialFill, readBottleInput } from "./bottle-input";
import { accordFilters, emptyFilters, filterBottles, formatFill, formatGridFill, parseTags } from "./collection";

function editor() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    brand: "  Maison  ", name: "Thé", concentration: "EDT", volumeMl: "75.5", remainingPct: "100",
    batchCode: "ABC", isClone: "on", inspiredBy: "Eau de Nuit", topNotes: "Iris, Orange", heartNotes: "Lily",
    baseNotes: "Vetiver", accords: "Green, fresh, FRESH",
  })) form.set(key, value);
  form.append("seasons", "spring");
  form.append("seasons", "fall");
  return form;
}

afterAll(() => db.delete());

it("parses optional profile tags, clone details, seasons and decimal volume", () => {
  expect(parseTags(" iris, , IRIS, fig, ,")).toEqual(["iris", "fig"]);
  const form = editor();
  expect(readBottleInput(form)).toMatchObject({ success: true, data: {
    brand: "Maison", name: "Thé", concentration: "EDT", volumeMl: 75.5,
    isClone: true, inspiredBy: "Eau de Nuit", topNotes: ["Iris", "Orange"], heartNotes: ["Lily"],
    baseNotes: ["Vetiver"], accords: ["Green", "fresh"], seasons: ["spring", "fall"],
  } });
  form.delete("isClone");
  form.set("remainingPct", "0");
  expect(readBottleInput(form)).toMatchObject({ success: true, data: { isClone: false, inspiredBy: "", remainingPct: 0 } });
  form.set("volumeMl", "0");
  expect(readBottleInput(form).success).toBe(false);
  form.set("volumeMl", "50");
  form.set("brand", "  ");
  expect(readBottleInput(form).success).toBe(false);
});

it("preserves newer stock, checkpoint history and unchanged imported tags while editing", async () => {
  const bottle = await createFragrance({
    brand: "Maison", name: "Test", concentration: "EDT", volumeMl: 50,
    remainingPct: 80.163, accords: ["Green, fresh, FRESH"],
  });
  const form = editor();
  form.set("remainingPct", initialFill(bottle));
  await addMaturationNote(bottle.id, { date: "2026-02-04", text: "More depth" });
  await updateFragrance(bottle.id, { remainingPct: 78.123 });
  const input = readBottleInput(form, undefined, bottle);
  if (!input.success) throw input.error;
  const row = await updateFragrance(bottle.id, input.data);
  expect(row).toMatchObject({
    name: "Thé", remainingPct: 78.123, accords: ["Green, fresh, FRESH"], maturationNotes: [{ text: "More depth" }],
  });
  const removal = readBottleInput(form, undefined, { ...bottle, photo: new Blob() });
  if (!removal.success) throw removal.error;
  expect(removal.data).toHaveProperty("photo", undefined);
});

it("combines accent-insensitive search, exact accord chips and clone filtering", () => {
  const input = readBottleInput(editor());
  if (!input.success) throw input.error;
  const now = new Date().toISOString();
  const bottle = fragranceSchema.parse({
    ...input.data, id: crypto.randomUUID(), createdAt: now, updatedAt: now, maturationNotes: [],
  });
  const other = { ...bottle, id: crypto.randomUUID(), isClone: false, accords: ["green", "fresh spicy"] };
  const bottles = [bottle, other];
  expect(accordFilters(bottles)).toEqual([["fresh", "Fresh"], ["fresh spicy", "Fresh Spicy"], ["green", "Green"]]);
  expect(other.accords).toEqual(["green", "fresh spicy"]);
  expect(filterBottles(bottles, { ...emptyFilters, accord: "fresh" })).toEqual([bottle]);
  expect(filterBottles(bottles, { query: "orangE the maison NIGHT", accord: "green", clones: true })).toEqual([]);
  expect(filterBottles(bottles, { query: "orange thE MAISON nuit", accord: "green", clones: true })).toEqual([bottle]);
});

it("keeps near-empty and nearly-full amounts distinct from zero and full", () => {
  expect([0, 0.01, 46.26, 99.99, 100].map(formatFill)).toEqual(["0%", "<0.1%", "46.3%", ">99.9%", "100%"]);
  expect([0, 0.01, 46.26, 79.52, 99.99, 100].map(formatGridFill)).toEqual(["0%", "<1%", "46%", "80%", ">99%", "100%"]);
});
