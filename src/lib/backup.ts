import type { Table } from "dexie";
import { z } from "zod";
import { db } from "./db";
import { displayNameSchema, readDisplayName, saveDisplayName } from "./profile";
import {
  bottleFileSchema,
  bottlePhotoSchema,
  FILE_TYPES,
  fragranceSchema,
  layeringComboSchema,
  MAX_FILE_BYTES,
  MAX_FILE_NAME,
  MAX_FILES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  validateFile,
  validateMedia,
  validatePhoto,
  wearLogSchema,
  type BottleFile,
  type BottlePhoto,
  type Fragrance,
} from "./schemas";

const photoPrefixes = {
  "image/webp": "data:image/webp;base64,",
  "image/jpeg": "data:image/jpeg;base64,",
} as const;
const maxPhotoChars = 4 * Math.ceil(MAX_PHOTO_BYTES / 3);
const maxFileChars = 4 * Math.ceil(MAX_FILE_BYTES / 3);

function photoMimeFromUrl(url: string): keyof typeof photoPrefixes | undefined {
  return (Object.keys(photoPrefixes) as (keyof typeof photoPrefixes)[])
    .find((type) => url.startsWith(photoPrefixes[type]));
}

function isPortablePhoto(url: string) {
  const type = photoMimeFromUrl(url);
  return Boolean(type) && url.length <= photoPrefixes[type!].length + maxPhotoChars;
}

const portablePhoto = z.string().refine(isPortablePhoto);
const portableFragrance = fragranceSchema.extend({
  photo: portablePhoto.optional(),
  photos: z.array(z.strictObject({
    id: bottlePhotoSchema.shape.id,
    blob: portablePhoto,
  })).max(MAX_PHOTOS).optional(),
  files: z.array(z.strictObject({
    id: bottleFileSchema.shape.id,
    name: z.string().trim().min(1).max(MAX_FILE_NAME),
    type: z.enum(FILE_TYPES),
    blob: z.string().superRefine((url, ctx) => {
      const type = FILE_TYPES.find((item) => url.startsWith(`data:${item};base64,`));
      if (!type || url.length > `data:${type};base64,`.length + maxFileChars) {
        ctx.addIssue({ code: "custom", message: "Invalid backup file." });
      }
    }),
  })).max(MAX_FILES).optional(),
});

// Require a self-contained snapshot: a file cannot depend on a particular
// device's local collection to make its references valid.
const backupSchema = z.strictObject({
  format: z.literal("layerly"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  profile: z.strictObject({ displayName: displayNameSchema }).optional(),
  fragrances: z.array(portableFragrance),
  wear_logs: z.array(wearLogSchema),
  layering_combos: z.array(layeringComboSchema),
}).superRefine(({ fragrances, wear_logs, layering_combos }, ctx) => {
  for (const rows of [fragrances, wear_logs, layering_combos]) {
    if (new Set(rows.map((row) => row.id)).size !== rows.length) {
      ctx.addIssue({ code: "custom", message: "Duplicate record ID in backup." });
    }
  }
  const owned = new Set(fragrances.map((row) => row.id));
  if (wear_logs.some((log) => !owned.has(log.fragranceId)) ||
      layering_combos.some((combo) => combo.fragranceIds.some((id) => !owned.has(id)))) {
    ctx.addIssue({ code: "custom", message: "Backup references a missing fragrance." });
  }
});

async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  // Chunk the spread to stay under browser argument-count limits.
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string) {
  const binary = atob(base64);
  if (btoa(binary) !== base64) throw new Error("Invalid backup encoding.");
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function encodePhoto(photo: Blob) {
  await validatePhoto(photo);
  const prefix = photo.type === "image/jpeg" ? photoPrefixes["image/jpeg"] : photoPrefixes["image/webp"];
  return prefix + await blobToBase64(photo);
}

async function decodePhoto(url: string) {
  const type = photoMimeFromUrl(url);
  if (!type) throw new Error("Invalid backup photo encoding.");
  const photo = new Blob([base64ToBytes(url.slice(photoPrefixes[type].length))], { type });
  await validatePhoto(photo);
  return photo;
}

async function encodeFile(file: BottleFile) {
  await validateFile(file);
  return {
    id: file.id,
    name: file.name,
    type: file.type,
    blob: `data:${file.type};base64,${await blobToBase64(file.blob)}`,
  };
}

async function decodeFile(file: { id: string; name: string; type: BottleFile["type"]; blob: string }) {
  const prefix = `data:${file.type};base64,`;
  if (!file.blob.startsWith(prefix)) throw new Error("Invalid backup file encoding.");
  const decoded: BottleFile = {
    id: file.id,
    name: file.name,
    type: file.type,
    blob: new Blob([base64ToBytes(file.blob.slice(prefix.length))], { type: file.type }),
  };
  await validateFile(decoded);
  return decoded;
}

async function encodeBottle(bottle: Fragrance) {
  await validateMedia(bottle);
  const { photo, photos, files, ...rest } = bottle;
  return {
    ...rest,
    ...(photo ? { photo: await encodePhoto(photo) } : {}),
    ...(photos?.length ? { photos: await Promise.all(photos.map(async (item) => ({ id: item.id, blob: await encodePhoto(item.blob) }))) } : {}),
    ...(files?.length ? { files: await Promise.all(files.map(encodeFile)) } : {}),
  };
}

async function decodeBottle(bottle: z.infer<typeof portableFragrance>): Promise<Fragrance> {
  const photos: BottlePhoto[] = [];
  for (const photo of bottle.photos ?? []) photos.push({ id: photo.id, blob: await decodePhoto(photo.blob) });
  const files: BottleFile[] = [];
  for (const file of bottle.files ?? []) files.push(await decodeFile(file));
  const decoded = {
    ...bottle,
    photo: bottle.photo ? await decodePhoto(bottle.photo) : undefined,
    photos,
    files,
  };
  await validateMedia(decoded);
  return decoded;
}

export async function exportBackup(): Promise<string> {
  const [bottles, wear_logs, layering_combos] = await db.transaction(
    "r", db.fragrances, db.wear_logs, db.layering_combos,
    () => Promise.all([
      db.fragrances.toArray(),
      db.wear_logs.toArray(),
      db.layering_combos.toArray(),
    ]),
  );
  // Blob I/O must happen outside the IndexedDB transaction.
  const fragrances = [];
  for (const bottle of bottles) fragrances.push(await encodeBottle(bottle));
  return JSON.stringify(backupSchema.parse({
    format: "layerly",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: { displayName: readDisplayName() ?? "" },
    fragrances,
    wear_logs,
    layering_combos,
  }));
}

export async function downloadBackup(): Promise<void> {
  const json = await exportBackup();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  link.download = `layerly-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function addMissing<T extends { id: string }>(table: Table<T, string>, rows: T[]) {
  const existing = new Set(await table.toCollection().primaryKeys());
  const missing = rows.filter((row) => !existing.has(row.id));
  if (missing.length) await table.bulkAdd(missing);
  return missing.length;
}

/** Merge by ID, keeping local records. Restoring history never replays deductions. */
export async function importBackup(json: string) {
  const backup = backupSchema.parse(JSON.parse(json));
  const bottles: Fragrance[] = [];
  for (const bottle of backup.fragrances) bottles.push(await decodeBottle(bottle));
  const result = await db.transaction("rw", db.fragrances, db.wear_logs, db.layering_combos, async () => {
    const fragrances = await addMissing(db.fragrances, bottles);
    const wearLogs = await addMissing(db.wear_logs, backup.wear_logs);
    const layeringCombos = await addMissing(db.layering_combos, backup.layering_combos);
    const added = fragrances + wearLogs + layeringCombos;
    const skipped = bottles.length + backup.wear_logs.length + backup.layering_combos.length - added;
    return { fragrances, wearLogs, layeringCombos, added, skipped };
  });
  // localStorage cannot join an IndexedDB transaction. Only touch it after
  // commit, and report a blocked write separately from record failures.
  const name = backup.profile?.displayName;
  if (name && readDisplayName() === null) {
    return { ...result, profile: saveDisplayName(name) ? "restored" : "blocked" };
  }
  return { ...result, profile: "unchanged" };
}

/** Keep offline assets, appearance, welcome and version preferences intact. */
export async function resetData() {
  await db.transaction("rw", db.fragrances, db.wear_logs, db.layering_combos, async () => {
    await db.wear_logs.clear();
    await db.layering_combos.clear();
    await db.fragrances.clear();
  });
  return { profileReset: readDisplayName() === null || saveDisplayName(null) };
}
