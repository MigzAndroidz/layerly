import { ChevronDown, CloudSun, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { weatherLabels } from "@/components/logs/wear";
import { WEATHER, type Weather } from "@/lib/schemas";

export function ContextPill<T extends string>({ label, caption, icon: Icon, options, labels, value, onChange }: {
  label: string;
  caption?: string;
  icon: LucideIcon;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <label className="relative flex min-h-12 min-w-0 items-center gap-2 rounded-full border border-hairline bg-pill px-3 text-sm font-semibold focus-within:outline-2 focus-within:outline-offset-2 sm:px-4">
      <Icon size={18} className="shrink-0" aria-hidden />
      <span aria-hidden className="min-w-0 truncate leading-tight whitespace-nowrap">
        {caption && <span className="block text-xs font-medium text-secondary">{caption}</span>}
        {labels[value]}
      </span>
      <ChevronDown size={16} className="ml-auto shrink-0 text-secondary" aria-hidden />
      <select
        aria-label={label}
        value={value}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(event) => {
          const next = options.find((item) => item === event.target.value);
          if (next) onChange(next);
        }}
      >
        {options.map((item) => <option key={item} value={item}>{labels[item]}</option>)}
      </select>
    </label>
  );
}

const key = "layerly:weather";
const defaultWeather: Weather = "hot_humid";
let sessionWeather: Weather | undefined;

function readWeather() {
  if (sessionWeather) return sessionWeather;
  try {
    const stored = localStorage.getItem(key);
    return WEATHER.find((weather) => weather === stored) ?? defaultWeather;
  } catch {
    return defaultWeather;
  }
}

function subscribe(update: () => void) {
  window.addEventListener(key, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(key, update);
    window.removeEventListener("storage", update);
  };
}

function selectWeather(weather: Weather) {
  try {
    localStorage.setItem(key, weather);
    sessionWeather = undefined;
  } catch {
    // Keep the manual choice for this session when preferences are blocked.
    sessionWeather = weather;
  }
  window.dispatchEvent(new Event(key));
}

export function useWeather() {
  return useSyncExternalStore(subscribe, readWeather, () => defaultWeather);
}

export function WeatherPill({ value, caption }: { value: Weather; caption?: string }) {
  return <ContextPill label="Weather" caption={caption} icon={CloudSun} options={WEATHER} labels={weatherLabels} value={value} onChange={selectWeather} />;
}
