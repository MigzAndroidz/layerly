import { z } from "zod";

export const nameKey = "layerly:displayName";
export const welcomeKey = "layerly:welcomed";
export const nameLimit = 40;
export const displayNameSchema = z.string().trim().max(nameLimit).regex(/^\P{Cc}*$/u);

// A missing name (skipped or reset) can be restored. An explicitly cleared
// name is an empty string and counts as a local edit during a merge.
export function readDisplayName() {
  try {
    return displayNameSchema.safeParse(localStorage.getItem(nameKey)).data ?? null;
  } catch {
    return null;
  }
}

export function saveDisplayName(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(nameKey);
    else localStorage.setItem(nameKey, displayNameSchema.parse(value));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(nameKey));
  return true;
}

export function greeting(hour: number, name: string | null) {
  const period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  return `Good ${period}${name ? `, ${name}` : ""}`;
}

export function recordVersion(version: string) {
  const key = "layerly_last_version";
  try {
    const previous = localStorage.getItem(key);
    if (previous === version) return false;
    localStorage.setItem(key, version);
    return previous !== null;
  } catch {
    return false;
  }
}
