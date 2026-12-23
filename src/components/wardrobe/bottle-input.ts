import { fragranceInputSchema, type Fragrance, type FragranceInput } from "../../lib/schemas";
import { parseTags } from "./collection";

// Maturation has its own transactional append, never round-trip it through the editor.
const editorSchema = fragranceInputSchema.omit({ maturationNotes: true });

export function initialFill(bottle?: Fragrance) {
  return String(Number((bottle?.remainingPct ?? 100).toFixed(2)));
}

export function readBottleInput(form: FormData, photo?: Blob, bottle?: Fragrance) {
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
  });
  if (!result.success) return result;
  const data: FragranceInput = result.data;
  // Don't undo concurrent spray deductions or round a precise stock value.
  if (bottle && form.get("remainingPct") === initialFill(bottle)) delete data.remainingPct;
  if (bottle && photo === bottle.photo) delete data.photo;
  return { success: true, data } as const;
}
