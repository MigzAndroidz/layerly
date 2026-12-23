"use client";

import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light" | "system";

function readTheme(): Theme {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "system" ? value : "dark";
}

function subscribe(update: () => void) {
  window.addEventListener("layerly-appearance", update);
  return () => window.removeEventListener("layerly-appearance", update);
}

function setPreference(key: "theme" | "grayscale", value: string) {
  document.documentElement.dataset[key] = value;
  try {
    localStorage.setItem(`layerly:${key}`, value);
  } catch {
    // Preferences still apply to this session if localStorage is unavailable.
  }
  window.dispatchEvent(new Event("layerly-appearance"));
}

export function useAppearance() {
  const theme = useSyncExternalStore(subscribe, readTheme, (): Theme => "dark");
  const grayscale = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.grayscale !== "false",
    () => true,
  );
  return {
    theme,
    grayscale,
    setTheme: (theme: Theme) => setPreference("theme", theme),
    setGrayscale: (enabled: boolean) => setPreference("grayscale", String(enabled)),
  };
}
