import { db } from "./db";

/** Persistence is best-effort; unavailable storage APIs must not block offline use. */
export async function isStoragePersisted(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}

export async function requestStoragePersistence(): Promise<boolean> {
  if (await isStoragePersisted()) return true;
  try {
    return (await globalThis.navigator?.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

let opening: Promise<boolean> | undefined;

export function initializeStorage(): Promise<boolean> {
  // Share overlapping startup calls (including React development remounts).
  opening ??= db.open().then(requestStoragePersistence).finally(() => {
    opening = undefined;
  });
  return opening;
}
