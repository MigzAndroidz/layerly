import Dexie, { type Table } from "dexie";
import {
  clampPercentage,
  fragranceInputSchema,
  fragranceSchema,
  layeringComboInputSchema,
  layeringComboSchema,
  maturationNoteInputSchema,
  validateMedia,
  wearLogEditSchema,
  wearLogInputSchema,
  wearLogSchema,
  type Fragrance,
  type FragranceInput,
  type LayeringCombo,
  type LayeringComboInput,
  type MaturationNoteInput,
  type WearLog,
  type WearLogEdit,
  type WearLogInput,
} from "./schemas";

// Read these tables from live queries. Route writes through the helpers below.
export const db = new Dexie("layerly") as Dexie & {
  fragrances: Table<Fragrance, string>;
  wear_logs: Table<WearLog, string>;
  layering_combos: Table<LayeringCombo, string>;
};
db.version(1).stores({
  fragrances: "id, brand, name, [brand+name], concentration, remainingPct, *accords, *seasons, createdAt, updatedAt",
  wear_logs: "id, fragranceId, wornAt, [fragranceId+wornAt], [period+wornAt], weather, occasion",
  layering_combos: "id, name, *fragranceIds, weather, occasion, createdAt, updatedAt",
});

function newRecord() {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), createdAt: now, updatedAt: now };
}

async function getOwned<T>(table: Table<T, string>, id: string): Promise<T> {
  const row = await table.get(id);
  if (!row) throw new Error(`Record not found in ${table.name}.`);
  return row;
}

export async function createFragrance(input: FragranceInput) {
  const fields = fragranceInputSchema.parse(input);
  await validateMedia(fields);
  const row = fragranceSchema.parse({ ...fields, ...newRecord() });
  await db.fragrances.add(row);
  return row;
}

// Don't apply creation defaults to omitted patch fields (especially stock and notes).
const fragrancePatchSchema = fragranceSchema
  .omit({ id: true, createdAt: true, updatedAt: true })
  .extend({ remainingPct: fragranceInputSchema.shape.remainingPct.removeDefault() })
  .partial();

async function changeFragrance(id: string, changes: (current: Fragrance) => Partial<FragranceInput>) {
  return db.transaction("rw", db.fragrances, async () => {
    const current = await getOwned(db.fragrances, id);
    const row = fragranceSchema.parse({
      ...current,
      ...changes(current),
      updatedAt: new Date().toISOString(),
    });
    await db.fragrances.put(row);
    return row;
  });
}

export async function updateFragrance(id: string, patch: Partial<FragranceInput>) {
  const fields = fragrancePatchSchema.parse(patch);
  // Blob I/O must happen outside the IndexedDB transaction.
  const current = await getOwned(db.fragrances, id);
  await validateMedia({
    photo: "photo" in fields ? fields.photo : current.photo,
    photos: fields.photos ?? current.photos,
    files: fields.files ?? current.files,
  });
  return changeFragrance(id, () => fields);
}

export async function addMaturationNote(id: string, input: MaturationNoteInput) {
  const note = { ...maturationNoteInputSchema.parse(input), id: crypto.randomUUID() };
  return changeFragrance(id, (current) => ({
    maturationNotes: [...current.maturationNotes, note],
  }));
}

/** Deleting a bottle also removes its history and recipes; confirm this in the UI. */
export function deleteFragrance(id: string) {
  return db.transaction("rw", db.fragrances, db.wear_logs, db.layering_combos, async () => {
    await db.wear_logs.where("fragranceId").equals(id).delete();
    await db.layering_combos.where("fragranceIds").equals(id).delete();
    await db.fragrances.delete(id);
  });
}

/** A stock movement happens only at opt-in creation, not when editing or deleting history. */
export async function createWearLog(input: WearLogInput) {
  const fields = wearLogInputSchema.parse(input);
  return db.transaction("rw", db.wear_logs, db.fragrances, async () => {
    const bottle = await getOwned(db.fragrances, fields.fragranceId);
    const record = newRecord();
    const availableMl = (bottle.volumeMl * bottle.remainingPct) / 100;
    const deductedMl = Math.min(availableMl, fields.sprays * (fields.mlPerSpray ?? 0));
    if (deductedMl > 0) {
      const remainingPct = clampPercentage(((availableMl - deductedMl) / bottle.volumeMl) * 100);
      await db.fragrances.put(fragranceSchema.parse({
        ...bottle, remainingPct, updatedAt: record.createdAt,
      }));
    }
    const row = wearLogSchema.parse({ ...fields, ...record, deductedMl });
    await db.wear_logs.add(row);
    return row;
  });
}

export async function updateWearLog(id: string, patch: Partial<WearLogEdit>) {
  const fields = wearLogEditSchema.partial().parse(patch);
  return db.transaction("rw", db.wear_logs, db.fragrances, async () => {
    const current = await getOwned(db.wear_logs, id);
    const row = wearLogSchema.parse({ ...current, ...fields, updatedAt: new Date().toISOString() });
    await getOwned(db.fragrances, row.fragranceId);
    await db.wear_logs.put(row);
    return row;
  });
}

export function deleteWearLog(id: string) {
  return db.wear_logs.delete(id);
}

async function writeCombo(input: Partial<LayeringComboInput>, id?: string) {
  return db.transaction("rw", db.layering_combos, db.fragrances, async () => {
    const current = id === undefined ? newRecord() : await getOwned(db.layering_combos, id);
    const fields = id === undefined
      ? layeringComboInputSchema.parse(input)
      : layeringComboInputSchema.partial().parse(input);
    const merged = { ...current, ...fields };
    const row = layeringComboSchema.parse({
      ...merged,
      fragranceIds: merged.sprayMap?.map((step) => step.fragranceId),
      updatedAt: new Date().toISOString(),
    });
    const bottles = await db.fragrances.bulkGet(row.fragranceIds);
    if (bottles.some((bottle) => !bottle)) throw new Error("Use only bottles in your wardrobe.");
    if (id === undefined) await db.layering_combos.add(row);
    else await db.layering_combos.put(row);
    return row;
  });
}

export function createLayeringCombo(input: LayeringComboInput) {
  return writeCombo(input);
}

export function updateLayeringCombo(id: string, patch: Partial<LayeringComboInput>) {
  return writeCombo(patch, id);
}

export function deleteLayeringCombo(id: string) {
  return db.layering_combos.delete(id);
}
