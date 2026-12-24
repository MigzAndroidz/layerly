import { db } from "./db";

/** Persistence is best-effort; unavailable storage APIs must not block offline use. */
export async function isStoragePersisted(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}

export function canRequestPersistence(): boolean {
  try {
    return typeof globalThis.navigator?.storage?.persist === "function";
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

export async function storageStatus() {
  // Wait for any startup permission request before reporting its result.
  const persisted = await (opening ?? isStoragePersisted()).catch(() => false);
  try {
    const estimate = await globalThis.navigator?.storage?.estimate?.();
    return { persisted, usage: estimate?.usage, quota: estimate?.quota };
  } catch {
    return { persisted, usage: undefined, quota: undefined };
  }
}
