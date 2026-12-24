"use client";

import { SegmentedControl } from "@/components/ui";
import { useAppearance } from "@/lib/appearance";

export function AppearanceControls() {
  const { theme, setTheme, grayscale, setGrayscale } = useAppearance();
  return (
    <section aria-labelledby="appearance" className="surface grid gap-5 rounded-3xl p-5 md:grid-cols-2">
      <h2 id="appearance" className="text-xl font-semibold tracking-tight md:col-span-2">Appearance</h2>
      <div>
        <p className="mb-2 text-sm font-medium text-secondary">Theme</p>
        <SegmentedControl
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { label: "Dark", value: "dark" },
            { label: "Light", value: "light" },
            { label: "System", value: "system" },
          ]}
        />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-secondary">Bottle photos</p>
        <SegmentedControl
          label="Bottle photos"
          value={grayscale ? "grayscale" : "natural"}
          onChange={(value) => setGrayscale(value === "grayscale")}
          options={[
            { label: "Monochrome", value: "grayscale" },
            { label: "Natural", value: "natural" },
          ]}
        />
      </div>
    </section>
  );
}
