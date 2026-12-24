import type { Fragrance } from "../../lib/schemas";

export const emptyFilters = { query: "", clones: false, accord: "" };

function normalize(text: string) {
  return text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function accordFilters(bottles: Fragrance[]) {
  const labels = new Map<string, string>();
  for (const { accords } of bottles) {
    for (const accord of accords) {
      const title = accord.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase());
      labels.set(normalize(accord), title);
    }
  }
  return [...labels].sort(([a], [b]) => a.localeCompare(b));
}

export function filterBottles(bottles: Fragrance[], { query, clones, accord }: typeof emptyFilters) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return bottles.filter((bottle) => {
    if (clones && !bottle.isClone) return false;
    if (accord && !bottle.accords.some((item) => normalize(item) === accord)) return false;
    if (!words.length) return true;
    const text = normalize([
      bottle.brand, bottle.name, bottle.concentration, bottle.inspiredBy, bottle.batchCode,
      ...bottle.accords, ...bottle.topNotes, ...bottle.heartNotes, ...bottle.baseNotes, ...bottle.seasons,
    ].join(" "));
    return words.every((word) => text.includes(word));
  });
}

export function parseTags(text: string) {
  const tags = new Map<string, string>();
  for (const raw of text.split(",")) {
    const tag = raw.trim();
    if (tag && !tags.has(normalize(tag))) tags.set(normalize(tag), tag);
  }
  return [...tags.values()];
}

export function formatFill(value: number) {
  if (value > 0 && value < 0.1) return "<0.1%";
  if (value > 99.9 && value < 100) return ">99.9%";
  return `${Number(value.toFixed(1))}%`;
}

export function formatGridFill(value: number) {
  const rounded = Math.round(value);
  if (rounded === 0 && value > 0) return "<1%";
  if (rounded === 100 && value < 100) return ">99%";
  return `${rounded}%`;
}
