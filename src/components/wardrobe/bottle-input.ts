import {
  fragranceInputSchema,
  type BottleFile,
  type BottlePhoto,
  type Fragrance,
  type FragranceInput,
} from "../../lib/schemas";
import { parseTags } from "./collection";

// Maturation has its own transactional append, never round-trip it through the editor.
const editorSchema = fragranceInputSchema.omit({ maturationNotes: true });

export function initialFill(bottle?: Fragrance) {
  return String(Number((bottle?.remainingPct ?? 100).toFixed(2)));
}

function sameItems<T>(next: T[], current: T[] = []) {
  return next.length === current.length && next.every((item, index) => item === current[index]);
}

export function readBottleInput(
  form: FormData,
  photo?: Blob,
  bottle?: Fragrance,
  media?: { photos?: BottlePhoto[]; files?: BottleFile[] },
) {
  const tags = (key: "topNotes" | "heartNotes" | "baseNotes" | "accords") => {
    const text = String(form.get(key) ?? "");
    return bottle && text === bottle[key].join(", ") ? bottle[key] : parseTags(text);
  };
  const isClone = form.has("isClone");
  const result = editorSchema.safeParse({
    name: form.get("name"),
    brand: form.get("brand"),
    volumeMl: Number(form.get("volumeMl")),
    concentration: form.get("concentration"),
    remainingPct: Number(form.get("remainingPct")),
    batchCode: form.get("batchCode"),
    isClone,
    inspiredBy: isClone ? form.get("inspiredBy") : "",
    topNotes: tags("topNotes"),
    heartNotes: tags("heartNotes"),
    baseNotes: tags("baseNotes"),
    accords: tags("accords"),
    seasons: form.getAll("seasons"),
    photo,
    photos: media?.photos ?? [],
    files: media?.files ?? [],
  });
  if (!result.success) return result;
  const data: FragranceInput = result.data;
  // Don't undo concurrent spray deductions or round a precise stock value.
  if (bottle && form.get("remainingPct") === initialFill(bottle)) delete data.remainingPct;
  if (bottle && photo === bottle.photo) delete data.photo;
  if (bottle && sameItems(media?.photos ?? [], bottle.photos)) delete data.photos;
  if (bottle && sameItems(media?.files ?? [], bottle.files)) delete data.files;
  return { success: true, data } as const;
}
