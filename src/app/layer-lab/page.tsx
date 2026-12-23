"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Bookmark, ChevronDown, CloudSun, FlaskConical, CalendarDays, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RecipeCard, RecipeSheet, occasionLabels, weatherLabels } from "@/components/layer-lab/recipes";
import { Button, EmptyState, Page, Skeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { recommendLayers } from "@/lib/layering-engine";
import { OCCASIONS, WEATHER, type LayeringComboInput, type Occasion, type Weather } from "@/lib/schemas";

function ContextPill<T extends string>({ label, icon: Icon, options, labels, value, onChange }: {
  label: string;
  icon: LucideIcon;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <label className="relative flex min-h-12 min-w-0 items-center gap-2 rounded-full bg-pill px-3 text-sm font-semibold focus-within:outline-2 focus-within:outline-offset-2 sm:px-4">
      <Icon size={18} className="shrink-0" aria-hidden />
      <span aria-hidden className="truncate">{labels[value]}</span>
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

function recipeKey({ weather, occasion, score, warnings, sprayMap }: LayeringComboInput) {
  return JSON.stringify([weather, occasion, score, warnings, sprayMap]);
}

export default function LayerLabPage() {
  const wardrobe = useLiveQuery(() => db.fragrances.toArray());
  const saved = useLiveQuery(() => db.layering_combos.orderBy("createdAt").reverse().toArray());
  const [weather, setWeather] = useState<Weather>("hot_humid");
  const [occasion, setOccasion] = useState<Occasion>("casual");
  const [showSaved, setShowSaved] = useState(false);
  const [sheet, setSheet] = useState<{ key: string; open: boolean }>();
  const bottles = useMemo(() => new Map(wardrobe?.map((bottle) => [bottle.id, bottle])), [wardrobe]);
  const suggested = useMemo(() => recommendLayers(wardrobe ?? [], { weather, occasion }), [wardrobe, weather, occasion]);
  const cards = useMemo(() => {
    if (showSaved) return saved?.map((recipe) => ({ recipe, key: recipe.id, savedId: recipe.id })) ?? [];
    const savedIds = new Map(saved?.map((recipe) => [recipeKey(recipe), recipe.id]));
    return suggested.map((recipe) => {
      const key = recipeKey(recipe);
      return { recipe, key, savedId: savedIds.get(key) };
    });
  }, [saved, showSaved, suggested]);
  const loading = !wardrobe || !saved;
  const active = cards.find((card) => card.key === sheet?.key);

  return (
    <Page
      title="Layer Lab"
      subtitle={showSaved ? "Your saved recipes, kept on this device." : "Pair your bottles, from base to accent."}
      actions={
        <Button
          variant="secondary"
          className="min-h-11 px-4 text-sm"
          onClick={() => {
            setSheet(undefined);
            setShowSaved(!showSaved);
            window.scrollTo(0, 0);
          }}
        >
          {showSaved ? <><FlaskConical size={17} aria-hidden /> Discover</> : (
            <><Bookmark size={17} aria-hidden /> Saved{saved?.length ? ` (${saved.length})` : ""}</>
          )}
        </Button>
      }
    >
      {loading ? (
        <div role="status" className="space-y-5">
          <span className="sr-only">Loading recipes…</span>
          <Skeleton className="h-12 max-w-sm rounded-full" />
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      ) : showSaved && !saved.length ? (
        <EmptyState
          artwork={<Bookmark size={52} strokeWidth={1.2} aria-hidden />}
          title="No saved recipes"
          description="Open a spray map and tap Save Combo to keep it here."
          action={<Button onClick={() => setShowSaved(false)}>Discover recipes</Button>}
        />
      ) : !showSaved && !suggested.length ? (
        <EmptyState
          title="Start with a pair"
          description="You need two bottles with fragrance left to create your first spray map."
          action={<Link href="/wardrobe" className="button">Open Wardrobe</Link>}
        />
      ) : (
        <>
          {!showSaved && (
            <div className="mb-7 grid max-w-sm grid-cols-[1.1fr_1fr] gap-2">
              <ContextPill label="Weather" icon={CloudSun} options={WEATHER} labels={weatherLabels} value={weather} onChange={setWeather} />
              <ContextPill label="Occasion" icon={CalendarDays} options={OCCASIONS} labels={occasionLabels} value={occasion} onChange={setOccasion} />
            </div>
          )}
          <h2 className="mb-3 text-xl font-semibold tracking-tight" aria-live="polite">
            {showSaved ? "Saved recipes" : "Suggested recipes"}
            <span className="ml-2 text-base font-medium text-secondary">{cards.length}</span>
            {!showSaved && <span className="sr-only"> for {weatherLabels[weather]}, {occasionLabels[occasion]}</span>}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ key, recipe, savedId }) => (
              <RecipeCard
                key={key}
                recipe={recipe}
                bottles={bottles}
                saved={!!savedId}
                showContext={showSaved}
                onOpen={() => setSheet({ key, open: true })}
              />
            ))}
          </div>
        </>
      )}
      <RecipeSheet
        open={!!sheet?.open && !!active}
        onClose={() => sheet && setSheet({ ...sheet, open: false })}
        recipe={active?.recipe}
        bottles={bottles}
        savedId={active?.savedId}
      />
    </Page>
  );
}
