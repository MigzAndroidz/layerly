export const defaultTypedSpeed = 34;
export const defaultTypedDelay = 90;

export function typedCharacters(text: string) {
  return Array.from(text);
}

export function typedVisibleCount(
  length: number,
  elapsedMs: number,
  speedMs = defaultTypedSpeed,
  delayMs = defaultTypedDelay,
  reducedMotion = false,
  skipped = false,
) {
  if (length <= 0) return 0;
  if (reducedMotion || skipped) return length;
  if (elapsedMs < delayMs) return 0;
  if (speedMs <= 0) return length;
  return Math.min(length, Math.floor((elapsedMs - delayMs) / speedMs) + 1);
}

export function typedSlice(text: string, count: number) {
  return typedCharacters(text).slice(0, Math.max(0, count)).join("");
}

export function typedDuration(
  text: string,
  speedMs = defaultTypedSpeed,
  delayMs = defaultTypedDelay,
) {
  const length = typedCharacters(text).length;
  if (length <= 0) return 0;
  return delayMs + Math.max(0, length - 1) * Math.max(0, speedMs);
}

