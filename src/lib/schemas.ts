import { z } from "zod";

export const CONCENTRATIONS = ["Mist", "EDC", "EDT", "EDP", "Parfum", "Extrait", "Oil"] as const;
export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
export const WEATHER = ["hot_humid", "hot_dry", "warm", "mild", "cool", "cold", "rainy"] as const;
export const OCCASIONS = ["casual", "office", "date", "formal", "night_out", "gym"] as const;
export const MAX_PHOTO_BYTES = 250 * 1024;
export const MAX_MATURATION_NOTES = 20;
export const MIN_ML_PER_SPRAY = 0.12;
export const MAX_ML_PER_SPRAY = 0.15;

export type Concentration = (typeof CONCENTRATIONS)[number];
export type Season = (typeof SEASONS)[number];
export type Weather = (typeof WEATHER)[number];
export type Occasion = (typeof OCCASIONS)[number];

export function clampPercentage(value: number) {
  return Math.min(100, Math.max(0, value));
}

const id = z.uuid();
// Fixed precision UTC strings sort chronologically in IndexedDB.
const timestamp = z.iso.datetime({ precision: 3 });
const metadata = { id, createdAt: timestamp, updatedAt: timestamp };
const label = z.string().trim().min(1).max(120);
const tags = z.array(label).max(64);
const percentage = z.number().min(0).max(100);
const weather = z.enum(WEATHER);
const occasion = z.enum(OCCASIONS);
const sprays = z.int().min(1).max(100);

export const photoSchema = z.instanceof(Blob).refine(
  (photo) => (photo.type === "image/webp" || photo.type === "image/jpeg")
    && photo.size > 0 && photo.size <= MAX_PHOTO_BYTES,
  "Choose a WebP or JPEG image up to 250 KB.",
);

// Check the container too: the MIME type on a Blob can be set arbitrarily.
// Read bytes before starting an IndexedDB transaction to avoid auto-commit.
export async function validatePhoto(photo: Blob) {
  photoSchema.parse(photo);
  const header = await photo.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(header);
  if (photo.type === "image/jpeg") {
    if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      throw new Error("Invalid JPEG image.");
    }
    return;
  }
  const text = String.fromCharCode(...bytes);
  if (!/^RIFF.{4}WEBPVP8[ LX]$/s.test(text) || new DataView(header).getUint32(4, true) + 8 !== photo.size) {
    throw new Error("Invalid WebP image.");
  }
}

export const maturationNoteInputSchema = z.strictObject({
  date: z.iso.date(),
  text: z.string().trim().min(1).max(2000),
});
export const maturationNoteSchema = maturationNoteInputSchema.extend({ id });
export type MaturationNote = z.infer<typeof maturationNoteSchema>;
export type MaturationNoteInput = z.input<typeof maturationNoteInputSchema>;

const fragranceFields = z.strictObject({
  brand: label,
  name: label,
  concentration: z.enum(CONCENTRATIONS),
  isClone: z.boolean(),
  inspiredBy: z.string().trim().max(240),
  volumeMl: z.number().positive().max(10000),
  remainingPct: percentage,
  batchCode: z.string().trim().max(120),
  topNotes: tags,
  heartNotes: tags,
  baseNotes: tags,
  accords: tags,
  seasons: z.array(z.enum(SEASONS)).max(SEASONS.length),
  photo: photoSchema.optional(),
  maturationNotes: z.array(maturationNoteSchema).max(MAX_MATURATION_NOTES).refine(
    (notes) => new Set(notes.map((note) => note.id)).size === notes.length,
    "Maturation note IDs must be unique.",
  ),
});

// Clamp form entries, but reject invalid stored percentages in portable backups.
export const fragranceInputSchema = fragranceFields.extend({
  remainingPct: z.number().transform(clampPercentage).default(100),
  isClone: fragranceFields.shape.isClone.default(false),
  inspiredBy: fragranceFields.shape.inspiredBy.default(""),
  batchCode: fragranceFields.shape.batchCode.default(""),
  topNotes: tags.default([]),
  heartNotes: tags.default([]),
  baseNotes: tags.default([]),
  accords: tags.default([]),
  seasons: fragranceFields.shape.seasons.default([]),
  maturationNotes: fragranceFields.shape.maturationNotes.default([]),
});
export const fragranceSchema = fragranceFields.extend(metadata);
export type FragranceInput = z.input<typeof fragranceInputSchema>;
export type Fragrance = z.infer<typeof fragranceSchema>;

export const wearLogEditSchema = z.strictObject({
  fragranceId: id,
  wornAt: timestamp,
  period: z.enum(["SOTD", "SOTN"]),
  sprays,
  rating: z.number().min(1).max(5).optional(),
  longevityHours: z.number().min(0).max(168).optional(),
  weather: weather.optional(),
  occasion: occasion.optional(),
  notes: z.string().trim().max(2000).optional(),
});
export const wearLogInputSchema = wearLogEditSchema.extend({
  mlPerSpray: z.number().min(MIN_ML_PER_SPRAY).max(MAX_ML_PER_SPRAY).optional(),
});
export const wearLogSchema = wearLogInputSchema.extend({
  ...metadata,
  deductedMl: z.number().min(0).max(MAX_ML_PER_SPRAY * 100),
}).refine(
  (log) => log.mlPerSpray !== undefined || log.deductedMl === 0,
  "A deduction requires an opted-in spray volume.",
);
export type WearLogInput = z.input<typeof wearLogInputSchema>;
export type WearLogEdit = z.input<typeof wearLogEditSchema>;
export type WearLog = z.infer<typeof wearLogSchema>;

export const sprayStepSchema = z.strictObject({
  fragranceId: id,
  order: z.int().min(1).max(3),
  sprays,
  placement: z.string().trim().min(1).max(500),
  rationale: z.string().trim().min(1).max(1000),
});
export type SprayStep = z.infer<typeof sprayStepSchema>;

export const layeringComboInputSchema = z.strictObject({
  name: label,
  weather,
  occasion,
  score: percentage,
  sprayMap: z.array(sprayStepSchema).min(2).max(3)
    .refine((steps) => new Set(steps.map((step) => step.fragranceId)).size === steps.length,
      "Choose distinct bottles.")
    .refine((steps) => steps.every((step, index) => step.order === index + 1),
      "List spray steps in application order."),
  warnings: z.array(z.string().trim().min(1).max(1000)).max(20),
});
// Multi-entry index keys mirror the map; only the map is entered by the user.
export const layeringComboSchema = layeringComboInputSchema.extend({
  ...metadata,
  fragranceIds: z.array(id).min(2).max(3),
}).refine(
  ({ fragranceIds, sprayMap }) => fragranceIds.length === sprayMap.length &&
    sprayMap.every((step, index) => step.fragranceId === fragranceIds[index]),
  "Recipe bottles must match the spray map.",
);
export type LayeringComboInput = z.input<typeof layeringComboInputSchema>;
export type LayeringCombo = z.infer<typeof layeringComboSchema>;
