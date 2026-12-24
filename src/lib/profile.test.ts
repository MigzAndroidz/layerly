import { afterEach, expect, it, vi } from "vitest";
import { greeting, readDisplayName, recordVersion, saveDisplayName } from "./profile";

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  [0, "morning"], [11, "morning"], [12, "afternoon"],
  [17, "afternoon"], [18, "evening"], [23, "evening"],
] as const)("greets at local hour %i with or without a name", (hour, period) => {
  expect(greeting(hour, "Miguel")).toBe(`Good ${period}, Miguel`);
  expect(greeting(hour, null)).toBe(`Good ${period}`);
  expect(greeting(hour, "")).toBe(`Good ${period}`);
});

it("records the first version silently and announces a change only once", () => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  expect(recordVersion("0.1.0")).toBe(false);
  expect(values.get("layerly_last_version")).toBe("0.1.0");
  expect(recordVersion("0.1.0")).toBe(false);
  expect(recordVersion("0.2.0")).toBe(true);
  expect(values.get("layerly_last_version")).toBe("0.2.0");
  expect(recordVersion("0.2.0")).toBe(false);
});

it("doesn't claim an update or a saved name if storage is unavailable", () => {
  vi.stubGlobal("localStorage", undefined);
  expect(recordVersion("0.2.0")).toBe(false);
  expect(readDisplayName()).toBeNull();
  expect(saveDisplayName("Miguel")).toBe(false);
});
