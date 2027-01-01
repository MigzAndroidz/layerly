import { db } from "../../lib/db";

/** Local calendar day as YYYY-MM-DD, matching Logs grouping. */
export function localDayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayNumber(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function shiftDay(key: string, amount: number) {
  const [year, month, day] = key.split("-").map(Number);
  return localDayKey(new Date(year, month - 1, day + amount));
}

export type WearStreak = {
  current: number;
  longest: number;
};

/**
 * Current streak: consecutive local calendar days with at least one wear,
 * ending today or yesterday. A gap, or a last wear before yesterday, is 0.
 * Longest streak is the longest such run in the same day set.
 */
export function streaksFromDays(days: Iterable<string>, today: string): WearStreak {
  const unique = [...new Set(days)].sort();
  if (!unique.length) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let index = 1; index < unique.length; index++) {
    if (dayNumber(unique[index]) === dayNumber(unique[index - 1]) + 1) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }

  const worn = new Set(unique);
  const yesterday = shiftDay(today, -1);
  let cursor = worn.has(today) ? today : worn.has(yesterday) ? yesterday : undefined;
  let current = 0;
  while (cursor && worn.has(cursor)) {
    current += 1;
    cursor = shiftDay(cursor, -1);
  }
  return { current, longest };
}

export function streaksFromWears(wornAt: readonly string[], now = new Date()): WearStreak {
  const cutoff = now.toISOString();
  const days = wornAt
    .filter((value) => value <= cutoff)
    .map((value) => localDayKey(new Date(value)));
  return streaksFromDays(days, localDayKey(now));
}

export async function wearStreak(now = new Date()) {
  const cutoff = now.toISOString();
  const [logs, upcoming] = await Promise.all([
    db.wear_logs.where("wornAt").belowOrEqual(cutoff).toArray(),
    db.wear_logs.where("wornAt").above(cutoff).first(),
  ]);
  const streak = streaksFromWears(logs.map((log) => log.wornAt), now);
  // Recheck at the next local midnight or when a future-dated entry becomes current.
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  return {
    ...streak,
    refreshAt: upcoming ? Math.min(midnight, Date.parse(upcoming.wornAt)) : midnight,
  };
}

export function streakLabel(current: number) {
  return current === 1 ? "1-day streak" : `${current}-day streak`;
}

export function streakSummary({ current, longest }: WearStreak) {
  if (current === 0 && longest === 0) return "No wear streak yet.";
  if (current === 0) return `No current wear streak. Longest streak: ${longest} ${longest === 1 ? "day" : "days"}.`;
  const currentText = current === 1 ? "1 day" : `${current} days`;
  const longestText = longest === 1 ? "1 day" : `${longest} days`;
  return `Wear streak: ${currentText}. Longest streak: ${longestText}.`;
}
