import type { Fragrance, WearLog } from "@/lib/schemas";

function localStamp(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString();
}

export type ChartSlice = {
  key: string;
  label: string;
  value: number;
};

export const fillBuckets = [
  { key: "full", label: "Full (75–100%)", min: 75 },
  { key: "half", label: "Half (25–74%)", min: 25 },
  { key: "low", label: "Low (1–24%)", min: 0.0001 },
  { key: "empty", label: "Empty (0%)", min: 0 },
] as const;

function localDay(iso: string) {
  return localStamp(iso).slice(0, 10);
}

function localMonth(iso: string) {
  return localStamp(iso).slice(0, 7);
}

function parseDay(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

function formatDay(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(day: string, amount: number) {
  const date = parseDay(day);
  date.setDate(date.getDate() + amount);
  return formatDay(date);
}

function daySpan(start: string, end: string) {
  return Math.round((parseDay(end).getTime() - parseDay(start).getTime()) / 86_400_000);
}

function startOfWeek(day: string) {
  const date = parseDay(day);
  const weekday = date.getDay();
  date.setDate(date.getDate() - weekday);
  return formatDay(date);
}

function monthLabel(month: string) {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" }).format(new Date(year, value - 1, 1));
}

function dayLabel(day: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(parseDay(day));
}

function weekLabel(week: string) {
  return `Week of ${dayLabel(week)}`;
}

function countBy(keys: string[]) {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

function fillRange(start: string, end: string, step: (current: string) => string, counts: Map<string, number>, label: (key: string) => string) {
  const slices: ChartSlice[] = [];
  for (let current = start; current <= end; current = step(current)) {
    slices.push({ key: current, label: label(current), value: counts.get(current) ?? 0 });
  }
  return slices;
}

export function wearsPerBottle(logs: WearLog[], bottles: Fragrance[]): ChartSlice[] {
  const names = new Map(bottles.map((bottle) => [bottle.id, bottle.name]));
  const counts = countBy(logs.map((log) => log.fragranceId));
  return [...counts]
    .map(([key, value]) => ({ key, label: names.get(key) ?? "Unknown fragrance", value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function wearsPerMonth(logs: WearLog[]): ChartSlice[] {
  if (!logs.length) return [];
  const months = logs.map((log) => localMonth(log.wornAt)).sort();
  const counts = countBy(months);
  const start = months[0];
  const end = months[months.length - 1];
  const slices: ChartSlice[] = [];
  let [year, month] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  while (year < endYear || (year === endYear && month <= endMonth)) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    slices.push({ key, label: monthLabel(key), value: counts.get(key) ?? 0 });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return slices;
}

export function wearsOverTime(logs: WearLog[]): ChartSlice[] {
  if (!logs.length) return [];
  const days = logs.map((log) => localDay(log.wornAt)).sort();
  const start = days[0];
  const end = days[days.length - 1];
  const span = daySpan(start, end);
  if (span <= 21) {
    return fillRange(start, end, (day) => addDays(day, 1), countBy(days), dayLabel);
  }
  if (span <= 120) {
    const weeks = days.map(startOfWeek);
    return fillRange(startOfWeek(start), startOfWeek(end), (week) => addDays(week, 7), countBy(weeks), weekLabel);
  }
  return wearsPerMonth(logs);
}

export function wardrobeByBrand(bottles: Fragrance[]): ChartSlice[] {
  const counts = new Map<string, number>();
  for (const bottle of bottles) counts.set(bottle.brand, (counts.get(bottle.brand) ?? 0) + 1);
  return [...counts]
    .map(([label, value]) => ({ key: label, label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function fillBucket(remainingPct: number) {
  if (remainingPct >= 75) return fillBuckets[0];
  if (remainingPct >= 25) return fillBuckets[1];
  if (remainingPct > 0) return fillBuckets[2];
  return fillBuckets[3];
}

export function wardrobeByFill(bottles: Fragrance[]): ChartSlice[] {
  const counts = new Map<string, number>(fillBuckets.map((bucket) => [bucket.key, 0]));
  for (const bottle of bottles) {
    const bucket = fillBucket(bottle.remainingPct);
    counts.set(bucket.key, (counts.get(bucket.key) ?? 0) + 1);
  }
  return fillBuckets
    .map((bucket) => ({ key: bucket.key, label: bucket.label, value: counts.get(bucket.key) ?? 0 }))
    .filter((slice) => slice.value > 0);
}

export function chartTotal(slices: ChartSlice[]) {
  return slices.reduce((sum, slice) => sum + slice.value, 0);
}

export function chartSummary(title: string, slices: ChartSlice[], unit: string) {
  if (!slices.length) return `${title}: no data.`;
  const parts = slices.map((slice) => `${slice.label} ${slice.value} ${slice.value === 1 ? unit.replace(/s$/, "") : unit}`);
  return `${title}: ${parts.join(", ")}.`;
}

export function easeOutCubic(t: number) {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

export function interpolateValue(from: number, to: number, progress: number) {
  return from + (to - from) * easeOutCubic(progress);
}
