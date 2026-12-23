import type { Occasion, Weather } from "@/lib/schemas";

export const weatherLabels: Record<Weather, string> = {
  hot_humid: "Hot & humid",
  hot_dry: "Hot & dry",
  warm: "Warm",
  mild: "Mild",
  cool: "Cool",
  cold: "Cold",
  rainy: "Rainy",
};

export const occasionLabels: Record<Occasion, string> = {
  casual: "Casual",
  office: "Office",
  date: "Date",
  formal: "Formal",
  night_out: "Night out",
  gym: "Gym",
};

export function formatMl(ml: number) {
  if (ml > 0 && ml < 0.001) return "<0.001 ml";
  return `${Number(ml.toFixed(3))} ml`;
}

/** datetime-local has no offset. Use the offset on the wear date, not today's. */
export function localMinute(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function wearTimestamp(local: string, original: string) {
  // Preserve the exact instant on unrelated edits, even in a repeated DST hour.
  if (local === localMinute(original)) return original;
  const date = new Date(local);
  if (!Number.isFinite(date.getTime())) return undefined;
  const iso = date.toISOString();
  return localMinute(iso) === local ? iso : undefined;
}
