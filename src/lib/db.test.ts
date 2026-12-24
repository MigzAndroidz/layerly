import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportBackup, importBackup, resetData } from "./backup";
import {
  addMaturationNote,
  createFragrance,
  createLayeringCombo,
  createWearLog,
  db,
  deleteFragrance,
  deleteLayeringCombo,
  deleteWearLog,
  updateFragrance,
  updateLayeringCombo,
  updateWearLog,
} from "./db";
import { nameKey, readDisplayName, saveDisplayName, welcomeKey } from "./profile";
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  type BottleFile,
  type BottlePhoto,
  type FragranceInput,
  type LayeringComboInput,
  type WearLogInput,
} from "./schemas";
import { canRequestPersistence, initializeStorage, isStoragePersisted, requestStoragePersistence, storageStatus } from "./storage";

const bottle: FragranceInput = {
  name: "Aventus",
  brand: "Creed",
  concentration: "EDP",
  volumeMl: 50,
  topNotes: ["Bergamot"],
  heartNotes: ["Jasmine"],
  baseNotes: ["Musk"],
  seasons: ["summer"],
  accords: ["fruity"],
};
const webp = "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v02aAA=";
const jpeg = "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIUAD//Z";
const photo = new Blob([Buffer.from(webp, "base64")], { type: "image/webp" });
const jpegPhoto = new Blob([Buffer.from(jpeg, "base64")], { type: "image/jpeg" });
const pdf = new Blob(["%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"], { type: "application/pdf" });
const extraPhoto = { id: "11111111-1111-4111-8111-111111111111", blob: jpegPhoto };
const receipt = { id: "22222222-2222-4222-8222-222222222222", name: "receipt.pdf", type: "application/pdf" as const, blob: pdf };
const note = { date: "2026-03-01", text: "Brighter after resting." };

function wear(fragranceId: string): WearLogInput {
  return {
    fragranceId, sprays: 4, period: "SOTD", wornAt: "2026-03-02T08:00:00.000Z",
    weather: "hot_humid", occasion: "casual", rating: 4, longevityHours: 6,
  };
}

function recipe(...ids: string[]): LayeringComboInput {
  return {
    name: "Evening mist", weather: "cool", occasion: "date", score: 80,
    warnings: ["Start light."],
    sprayMap: ids.map((fragranceId, index) => ({
      fragranceId, order: index + 1, sprays: 1, placement: "Wrist", rationale: "Balance.",
    })),
  };
}

beforeEach(async () => {
  await resetData();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
afterAll(() => db.delete());

describe("wardrobe", () => {
  it("clamps stock, preserves omitted fields, and rejects invalid patches", async () => {
    const row = await createFragrance({ ...bottle, remainingPct: 150, photo });
    expect(row.remainingPct).toBe(100);
    expect((await updateFragrance(row.id, { remainingPct: -2 })).remainingPct).toBe(0);
    const renamed = await updateFragrance(row.id, { name: "Cologne" });
    expect(renamed).toMatchObject({ name: "Cologne", remainingPct: 0, topNotes: ["Bergamot"] });
    expect(renamed.photo?.size).toBe(photo.size);
    await expect(updateFragrance(row.id, { volumeMl: 0 })).rejects.toThrow();
    await expect(updateFragrance(row.id, { remainingPct: NaN })).rejects.toThrow();
    expect((await updateFragrance(row.id, { photo: undefined })).photo).toBeUndefined();
    expect((await db.fragrances.get(row.id))?.volumeMl).toBe(50);
  });

  it("enforces the 20-note cap even when two writes race", async () => {
    const maturationNotes = Array.from({ length: 19 }, () => ({ ...note, id: crypto.randomUUID() }));
    const row = await createFragrance({ ...bottle, maturationNotes });
    const results = await Promise.allSettled([addMaturationNote(row.id, note), addMaturationNote(row.id, note)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await db.fragrances.get(row.id))?.maturationNotes).toHaveLength(20);
    await expect(addMaturationNote(row.id, { ...note, date: "2026-02-29" })).rejects.toThrow();
  });

  it("stores a JPEG photo and rejects mislabeled or oversized photos", async () => {
    const row = await createFragrance({ ...bottle, photo: jpegPhoto });
    expect(row.photo?.type).toBe("image/jpeg");
    expect(row.photo?.size).toBe(jpegPhoto.size);
    for (const invalid of [
      new Blob(["not a webp"], { type: "image/webp" }),
      new Blob([photo], { type: "image/jpeg" }),
      new Blob([jpegPhoto], { type: "image/webp" }),
      new Blob(["not a jpeg"], { type: "image/jpeg" }),
      new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: "image/webp" }),
      new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: "image/jpeg" }),
    ]) {
      await expect(createFragrance({ ...bottle, name: "Rejected", photo: invalid })).rejects.toThrow();
    }
    expect(await db.fragrances.count()).toBe(1);
  });

  it("stores extra photos and files, and rejects unsafe or oversized attachments", async () => {
    const row = await createFragrance({ ...bottle, photo, photos: [extraPhoto], files: [receipt] });
    expect(row.photos).toHaveLength(1);
    expect(row.files?.[0]?.name).toBe("receipt.pdf");
    expect((await updateFragrance(row.id, { files: [] })).files).toEqual([]);
    await expect(createFragrance({
      ...bottle, name: "Too many", photo,
      photos: Array.from({ length: MAX_PHOTOS }, () => ({ id: crypto.randomUUID(), blob: jpegPhoto })),
    })).rejects.toThrow();
    await expect(createFragrance({
      ...bottle, name: "Bad file",
      files: [{ ...receipt, id: crypto.randomUUID(), name: "page.html", type: "text/plain", blob: new Blob(["<script>"], { type: "text/html" }) }],
    })).rejects.toThrow();
    await expect(createFragrance({
      ...bottle, name: "Fake pdf",
      files: [{ ...receipt, id: crypto.randomUUID(), blob: new Blob(["not a pdf"], { type: "application/pdf" }) }],
    })).rejects.toThrow();
    await expect(createFragrance({
      ...bottle, name: "Huge file",
      files: [{ ...receipt, id: crypto.randomUUID(), blob: new Blob([new Uint8Array(MAX_FILE_BYTES + 1)], { type: "application/pdf" }) }],
    })).rejects.toThrow();
    await expect(createFragrance({
      ...bottle, name: "Too many files",
      files: Array.from({ length: MAX_FILES + 1 }, () => ({ ...receipt, id: crypto.randomUUID() })),
    })).rejects.toThrow();
    expect(await db.fragrances.count()).toBe(1);
  });
});

describe("wear history", () => {
  it("deducts only on opt-in creation, never on edit or deletion", async () => {
    const { id } = await createFragrance(bottle);
    await createWearLog(wear(id));
    expect((await db.fragrances.get(id))?.remainingPct).toBe(100);
    const log = await createWearLog({ ...wear(id), mlPerSpray: 0.125 });
    expect(log.deductedMl).toBe(0.5);
    const updated = await updateWearLog(log.id, { sprays: 5, rating: 3 });
    expect(updated.deductedMl).toBe(0.5);
    await expect(updateWearLog(log.id, { fragranceId: crypto.randomUUID() })).rejects.toThrow();
    await deleteWearLog(log.id);
    expect((await db.fragrances.get(id))?.remainingPct).toBe(99);
  });

  it("serializes concurrent deductions, clamps to available stock, and indexes dates", async () => {
    const { id } = await createFragrance({ ...bottle, remainingPct: 2 });
    const logs = await Promise.all([
      createWearLog({ ...wear(id), mlPerSpray: 0.15 }),
      createWearLog({ ...wear(id), mlPerSpray: 0.12, period: "SOTN", wornAt: "2026-03-02T21:00:00.000Z" }),
    ]);
    expect(logs[0].deductedMl + logs[1].deductedMl).toBeCloseTo(1);
    expect((await db.fragrances.get(id))?.remainingPct).toBe(0);
    expect((await db.wear_logs.orderBy("wornAt").reverse().first())?.period).toBe("SOTN");
  });

  it("rejects invalid inputs and rolls back inventory if log creation fails", async () => {
    const { id } = await createFragrance(bottle);
    await expect(createWearLog(wear(crypto.randomUUID()))).rejects.toThrow();
    for (const patch of [{ mlPerSpray: 0.119 }, { mlPerSpray: 0.16 }, { sprays: -1 }, { rating: 6 }]) {
      await expect(createWearLog({ ...wear(id), ...patch })).rejects.toThrow();
    }
    vi.spyOn(db.wear_logs, "add").mockImplementationOnce(() => { throw new Error("write failed"); });
    await expect(createWearLog({ ...wear(id), mlPerSpray: 0.15 })).rejects.toThrow("write failed");
    expect((await db.fragrances.get(id))?.remainingPct).toBe(100);
    expect(await db.wear_logs.count()).toBe(0);
  });
});

it("requires 2–3 distinct owned bottles and cascades only linked records", async () => {
  const [a, b, c, d] = await Promise.all(["A", "B", "C", "D"].map(async (name) =>
    (await createFragrance({ ...bottle, name })).id));
  for (const ids of [[a], [a, a], [a, b, c, d], [a, crypto.randomUUID()]]) {
    await expect(createLayeringCombo(recipe(...ids))).rejects.toThrow();
  }
  const saved = await createLayeringCombo(recipe(a, b));
  const other = await createLayeringCombo(recipe(c, d));
  const updated = await updateLayeringCombo(saved.id, recipe(c, b, a));
  expect(updated.fragranceIds).toEqual([c, b, a]);
  await expect(updateLayeringCombo(saved.id, recipe(c, c))).rejects.toThrow();
  await createWearLog(wear(a));
  await createWearLog(wear(d));
  await deleteFragrance(a);
  expect(await db.layering_combos.toArray()).toEqual([other]);
  expect((await db.wear_logs.toArray()).map((log) => log.fragranceId)).toEqual([d]);
  await deleteLayeringCombo(other.id);
  expect(await db.layering_combos.count()).toBe(0);
});

describe("backups", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
  });

  async function seed() {
    const a = await createFragrance({ ...bottle, photo, isClone: true, inspiredBy: "Original", batchCode: "21" });
    const b = await createFragrance({ ...bottle, name: "Rain" });
    await addMaturationNote(a.id, note);
    await createWearLog({ ...wear(a.id), mlPerSpray: 0.125 });
    await createLayeringCombo(recipe(a.id, b.id));
    return { id: a.id, json: await exportBackup() };
  }

  it("round-trips every table, notes and exact photo bytes without replaying stock changes", async () => {
    const { id, json } = await seed();
    await resetData();
    expect(await importBackup(json)).toEqual({ fragrances: 2, wearLogs: 1, layeringCombos: 1, added: 4, skipped: 0, profile: "unchanged" });
    const restored = await db.fragrances.get(id);
    expect(restored?.remainingPct).toBe(99);
    expect(restored?.photo?.type).toBe("image/webp");
    expect(await restored?.photo?.arrayBuffer()).toEqual(await photo.arrayBuffer());
    expect(JSON.parse(await exportBackup())).toEqual({ ...JSON.parse(json), exportedAt: expect.any(String) });
  });

  it("round-trips a JPEG bottle photo", async () => {
    const row = await createFragrance({ ...bottle, photo: jpegPhoto });
    const json = await exportBackup();
    expect(JSON.parse(json).fragrances[0].photo.startsWith("data:image/jpeg;base64,")).toBe(true);
    await resetData();
    await importBackup(json);
    const restored = await db.fragrances.get(row.id);
    expect(restored?.photo?.type).toBe("image/jpeg");
    expect(await restored?.photo?.arrayBuffer()).toEqual(await jpegPhoto.arrayBuffer());
  });

  it("round-trips extra photos and files and still imports a legacy cover-only backup", async () => {
    const row = await createFragrance({ ...bottle, photo, photos: [extraPhoto], files: [receipt] });
    const json = await exportBackup();
    const exported = JSON.parse(json).fragrances[0];
    expect(exported.photos[0].blob.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(exported.files[0].blob.startsWith("data:application/pdf;base64,")).toBe(true);
    await resetData();
    await importBackup(json);
    const restored = await db.fragrances.get(row.id);
    expect(await restored?.photos?.[0]?.blob.arrayBuffer()).toEqual(await jpegPhoto.arrayBuffer());
    expect(await restored?.files?.[0]?.blob.arrayBuffer()).toEqual(await pdf.arrayBuffer());
    await resetData();
    const legacy = JSON.parse(json);
    delete legacy.fragrances[0].photos;
    delete legacy.fragrances[0].files;
    await importBackup(JSON.stringify(legacy));
    const coverOnly = await db.fragrances.get(row.id);
    expect(coverOnly?.photo?.type).toBe("image/webp");
    expect(coverOnly?.photos ?? []).toEqual([]);
    expect(coverOnly?.files ?? []).toEqual([]);
  });

  it("reimports a backup with the maximum photos and files", async () => {
    const maxPhoto = new Blob([
      Buffer.from(jpeg, "base64"),
      new Uint8Array(MAX_PHOTO_BYTES - jpegPhoto.size),
    ], { type: "image/jpeg" });
    const maxPdf = new Blob([
      "%PDF-",
      new Uint8Array(MAX_FILE_BYTES - 5),
    ], { type: "application/pdf" });
    const photos: BottlePhoto[] = Array.from({ length: MAX_PHOTOS - 1 }, () => ({
      id: crypto.randomUUID(), blob: maxPhoto,
    }));
    const files: BottleFile[] = Array.from({ length: MAX_FILES }, (_, index) => ({
      id: crypto.randomUUID(), name: `file-${index + 1}.pdf`, type: "application/pdf", blob: maxPdf,
    }));
    const row = await createFragrance({ ...bottle, photo: maxPhoto, photos, files });
    const json = await exportBackup();
    expect(json.length).toBeGreaterThan(MAX_FILE_BYTES * MAX_FILES);
    await resetData();
    expect((await importBackup(json)).fragrances).toBe(1);
    const restored = await db.fragrances.get(row.id);
    expect(restored?.photo?.size).toBe(MAX_PHOTO_BYTES);
    expect(restored?.photos).toHaveLength(MAX_PHOTOS - 1);
    expect(restored?.files).toHaveLength(MAX_FILES);
    expect(restored?.files?.[0]?.blob.size).toBe(MAX_FILE_BYTES);
    expect(await restored?.files?.[7]?.blob.arrayBuffer()).toEqual(await maxPdf.arrayBuffer());
  });

  it("restores a name after skipping or resetting, without undoing local edits or a clear", async () => {
    saveDisplayName("  Miguel  ");
    const json = await exportBackup();
    expect(JSON.parse(json).profile).toEqual({ displayName: "Miguel" });
    localStorage.setItem(welcomeKey, "true");
    localStorage.setItem("layerly_last_version", "0.2.0");
    await resetData();
    expect(localStorage.getItem(nameKey)).toBeNull();
    expect(localStorage.getItem(welcomeKey)).toBe("true");
    expect(localStorage.getItem("layerly_last_version")).toBe("0.2.0");
    expect((await importBackup(json)).profile).toBe("restored");
    expect(readDisplayName()).toBe("Miguel");
    for (const name of ["Migz", ""]) {
      saveDisplayName(name);
      expect((await importBackup(json)).profile).toBe("unchanged");
      expect(readDisplayName()).toBe(name);
    }
  });

  it("accepts older backups without a profile and reports blocked profile writes separately", async () => {
    saveDisplayName("Miguel");
    const { json } = await seed();
    const old = JSON.parse(json);
    delete old.profile;
    await resetData();
    expect((await importBackup(JSON.stringify(old))).added).toBe(4);
    expect(readDisplayName()).toBeNull();
    await resetData();
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(await importBackup(json)).toMatchObject({ added: 4, profile: "blocked" });
    expect(readDisplayName()).toBeNull();
  });

  it("keeps local edits on conflicts, fills gaps and permits repeated imports", async () => {
    const { id, json } = await seed();
    await updateFragrance(id, { name: "My local edit", remainingPct: 80 });
    await db.wear_logs.clear();
    expect(await importBackup(json)).toMatchObject({ added: 1, skipped: 3 });
    expect(await importBackup(json)).toMatchObject({ added: 0, skipped: 4 });
    expect(await db.fragrances.get(id)).toMatchObject({ name: "My local edit", remainingPct: 80 });
  });

  it("rejects malformed, duplicate, out-of-range and orphaned data before any write", async () => {
    const { json } = await seed();
    const data = JSON.parse(json);
    const [first, second] = data.fragrances;
    await resetData();
    await expect(importBackup("{")).rejects.toThrow();
    for (const patch of [
      { version: 2 },
      { profile: null },
      { profile: {} },
      { profile: { displayName: 42 } },
      { profile: { displayName: "a".repeat(41) } },
      { profile: { displayName: "one\ntwo" } },
      { profile: { displayName: "Miguel", extra: true } },
      { fragrances: [first, first, second] },
      { fragrances: [first] },
      { fragrances: [{ ...first, remainingPct: -1 }, second] },
      { fragrances: [{ ...first, photo: "data:image/webp;base64,YWJj" }, second] },
      { fragrances: [{ ...first, files: [{ id: crypto.randomUUID(), name: "x.pdf", type: "application/pdf", blob: "data:application/pdf;base64,YWJj" }] }, second] },
      { wear_logs: [{ ...data.wear_logs[0], fragranceId: crypto.randomUUID() }] },
      { layering_combos: [{ ...data.layering_combos[0], fragranceIds: [first.id, first.id] }] },
    ]) {
      await expect(importBackup(JSON.stringify({ ...data, ...patch }))).rejects.toThrow();
    }
    expect(await db.fragrances.count()).toBe(0);
  });

  it("rolls back all tables on a late reset or import failure", async () => {
    saveDisplayName("Miguel");
    const { json } = await seed();
    vi.spyOn(db.fragrances, "clear").mockImplementationOnce(() => { throw new Error("reset failed"); });
    await expect(resetData()).rejects.toThrow("reset failed");
    expect(readDisplayName()).toBe("Miguel");
    expect(await db.wear_logs.count()).toBe(1);
    expect(await db.layering_combos.count()).toBe(1);
    await resetData();
    vi.spyOn(db.layering_combos, "bulkAdd").mockImplementationOnce(() => { throw new Error("quota"); });
    await expect(importBackup(json)).rejects.toThrow("quota");
    expect(readDisplayName()).toBeNull();
    expect(await db.fragrances.count()).toBe(0);
    expect(await db.wear_logs.count()).toBe(0);
  });
});

it("checks persistence before asking, deduplicates startup and tolerates denied or absent APIs", async () => {
  const persist = vi.fn().mockResolvedValue(true);
  const persisted = vi.fn().mockResolvedValue(false);
  vi.stubGlobal("navigator", { storage: { persisted, persist } });
  expect(await Promise.all([initializeStorage(), initializeStorage()])).toEqual([true, true]);
  persisted.mockResolvedValue(true);
  expect(await initializeStorage()).toBe(true);
  expect(persist).toHaveBeenCalledTimes(1);
  persisted.mockRejectedValue(new Error("blocked"));
  persist.mockRejectedValue(new Error("denied"));
  expect(await initializeStorage()).toBe(false);
  vi.stubGlobal("navigator", undefined);
  expect(await isStoragePersisted()).toBe(false);
  expect(await initializeStorage()).toBe(false);
});

it("retries a denied startup request and skips another prompt once granted", async () => {
  const persist = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const persisted = vi.fn().mockResolvedValue(false);
  vi.stubGlobal("navigator", { storage: { persisted, persist } });
  expect(canRequestPersistence()).toBe(true);
  expect(await initializeStorage()).toBe(false);
  expect(await requestStoragePersistence()).toBe(true);
  persisted.mockResolvedValue(true);
  expect(await requestStoragePersistence()).toBe(true);
  expect(persist).toHaveBeenCalledTimes(2);
});

it("handles unsupported and blocked storage APIs without throwing", async () => {
  for (const navigator of [{ storage: {} }, { get storage() { throw new Error("blocked"); } }]) {
    vi.stubGlobal("navigator", navigator);
    expect(canRequestPersistence()).toBe(false);
    expect(await requestStoragePersistence()).toBe(false);
    expect(await storageStatus()).toEqual({ persisted: false, usage: undefined, quota: undefined });
  }
});

it("reports site usage independently of persistence and tolerates missing estimates", async () => {
  const estimate = vi.fn().mockResolvedValue({ usage: 1024, quota: 65536 });
  const persisted = vi.fn().mockResolvedValue(false);
  vi.stubGlobal("navigator", { storage: { persisted, estimate } });
  expect(await storageStatus()).toEqual({ persisted: false, usage: 1024, quota: 65536 });
  persisted.mockResolvedValue(true);
  estimate.mockRejectedValue(new Error("blocked"));
  expect(await storageStatus()).toEqual({ persisted: true, usage: undefined, quota: undefined });
  vi.stubGlobal("navigator", {});
  expect(await storageStatus()).toEqual({ persisted: false, usage: undefined, quota: undefined });
});
