import { db } from "../../lib/db";

function wearDay(wornAt: string, now: Date) {
  const date = new Date(wornAt);
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export async function lastWear(now = new Date()) {
  const current = now.toISOString();
  const [log, upcoming] = await Promise.all([
    db.wear_logs.where("wornAt").belowOrEqual(current).last(),
    db.wear_logs.where("wornAt").above(current).first(),
  ]);
  // Recheck at the next local midnight or when a future-dated entry becomes current.
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  return {
    log,
    day: log && wearDay(log.wornAt, now),
    refreshAt: upcoming ? Math.min(midnight, Date.parse(upcoming.wornAt)) : midnight,
  };
}
