import { afterEach, expect, it, vi } from "vitest";
import { prefersReducedMotion } from "./motion";
import {
  typedDuration,
  typedSlice,
  typedVisibleCount,
} from "./typed-text";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reveals characters after the delay at the configured speed and then completes", () => {
  expect(typedVisibleCount(4, 0, 40, 100)).toBe(0);
  expect(typedVisibleCount(4, 99, 40, 100)).toBe(0);
  expect(typedVisibleCount(4, 100, 40, 100)).toBe(1);
  expect(typedVisibleCount(4, 140, 40, 100)).toBe(2);
  expect(typedVisibleCount(4, 220, 40, 100)).toBe(4);
  expect(typedVisibleCount(4, 800, 40, 100)).toBe(4);
  expect(typedSlice("Logs", typedVisibleCount(4, 140, 40, 100))).toBe("Lo");
  expect(typedSlice("Logs", typedVisibleCount(4, 800, 40, 100))).toBe("Logs");
  expect(typedDuration("Logs", 40, 100)).toBe(220);
});

it("shows the full string immediately when motion is reduced or typing is skipped", () => {
  expect(typedVisibleCount(4, 0, 40, 100, true)).toBe(4);
  expect(typedVisibleCount(4, 0, 40, 100, false, true)).toBe(4);
  expect(typedSlice("Layer Lab", 9)).toBe("Layer Lab");
});

it("reads prefers-reduced-motion from the environment", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  expect(prefersReducedMotion()).toBe(true);
});
