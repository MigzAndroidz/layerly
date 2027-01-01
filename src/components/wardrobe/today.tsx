import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, Bookmark, ChevronRight, FlaskConical, History, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import { RecipeSheet } from "@/components/layer-lab/recipes";
import { cn, Skeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { recipeKey, recommendLayers } from "@/lib/layering-engine";
import type { Fragrance, LayeringComboInput, Weather } from "@/lib/schemas";
import { BottleImage } from "./artwork";
import { formatGridFill } from "./collection";
import { lastWear } from "./last-wear";
import { streakLabel, streakSummary, wearStreak } from "./wear-streak";

function LastWorn({ bottles }: { bottles: Map<string, Fragrance> }) {
  const [revision, setRevision] = useState(0);
  const latest = useLiveQuery(() => lastWear(), [revision]);
  const streak = useLiveQuery(() => wearStreak(), [revision]);
  const refreshAt = latest && streak ? Math.min(latest.refreshAt, streak.refreshAt) : undefined;

  useEffect(() => {
    if (!refreshAt) return;
    const refresh = () => setRevision((value) => value + 1);
    const timer = window.setTimeout(refresh, refreshAt - Date.now());
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refreshAt]);

  if (!latest || !streak) return <Skeleton className="h-16" />;
  const { log, day } = latest;
  const bottle = log && bottles.get(log.fragranceId);
  const emptyStreak = streak.current === 0;
  return (
    <Link
      href="/logs"
      className="flex min-w-0 items-center gap-3 border-t border-hairline px-4 py-2 transition hover:bg-pill focus-visible:-outline-offset-4 md:flex-col md:items-start md:justify-center md:gap-1 md:border-t-0 md:border-l md:px-6"
    >
      <History size={19} className="shrink-0 md:mb-1" aria-hidden />
      <span className="grid min-w-0 grow md:w-full md:grow-0">
        <span className="text-[.8125rem] text-secondary">
          Last worn{log && <> · <time dateTime={log.wornAt}>{day}</time></>}
        </span>
        <span className="truncate font-semibold tracking-tight md:text-xl">
          {log ? bottle?.name ?? "Unknown fragrance" : "Log your first wear"}
        </span>
        {bottle && <span className="hidden truncate text-sm text-secondary md:block">{bottle.brand} · {bottle.concentration}</span>}
        <span className={cn("mt-1 text-sm", emptyStreak ? "text-secondary" : "font-medium")}>
          <span aria-hidden>
            {emptyStreak
              ? streak.longest === 0 ? "No streak yet" : "No current streak"
              : streakLabel(streak.current)}
            {streak.longest > 0 && (
              <>
                <span className="font-normal text-secondary"> · Longest {streak.longest} {streak.longest === 1 ? "day" : "days"}</span>
              </>
            )}
          </span>
          <span className="sr-only">{streakSummary(streak)}</span>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm md:w-full">
        {bottle && (
          <span className="flex grow flex-col gap-1 md:flex-row md:items-center md:gap-3">
            {formatGridFill(bottle.remainingPct)} left
            <span className="h-1 grow overflow-hidden rounded-full bg-primary/15">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${bottle.remainingPct}%` }} />
            </span>
          </span>
        )}
        <span className="sr-only">Open logs</span>
        <ChevronRight size={16} aria-hidden />
      </span>
    </Link>
  );
}

function Suggestion({ bottles, recipe }: { bottles: Map<string, Fragrance>; recipe: LayeringComboInput }) {
  const [open, setOpen] = useState(false);
  const key = recipeKey(recipe);
  const savedId = useLiveQuery(async () => {
    const combo = await db.layering_combos.where("weather").equals(recipe.weather)
      .filter((item) => recipeKey(item) === key).first();
    return combo?.id ?? null;
  }, [key, recipe.weather]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex min-w-0 items-center gap-1 px-4 py-3 text-left transition hover:bg-pill focus-visible:-outline-offset-4 sm:px-6 sm:py-4"
        onClick={() => setOpen(true)}
      >
        <span className="grid min-w-0 grow justify-items-start gap-1.5">
          <span className="flex flex-wrap items-center gap-x-1.5 text-[.8125rem] font-medium text-secondary">
            <FlaskConical size={15} aria-hidden />
            Layer Lab · {recipe.score}% match
            {savedId && <><Bookmark size={13} fill="currentColor" aria-hidden /><span className="sr-only">Saved</span></>}
          </span>
          <span className="grid w-full min-w-0 text-xl leading-[1.13] font-semibold tracking-tight sm:text-2xl">
            {recipe.sprayMap.map(({ fragranceId, order }) => (
              <span key={fragranceId} className="truncate">
                {order > 1 && <span className="font-normal text-secondary">+ </span>}
                {bottles.get(fragranceId)?.name}
              </span>
            ))}
          </span>
          {recipe.warnings.length > 0 && (
            <span className="flex items-center gap-1.5 text-sm font-medium"><TriangleAlert size={16} aria-hidden />Possible clash</span>
          )}
          <span className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-inverse">
            View spray map <ArrowRight size={16} aria-hidden />
          </span>
        </span>
        <span aria-hidden className="flex w-[37%] max-w-44 shrink-0 items-end justify-center bg-radial from-primary/25 to-transparent to-75%">
          {recipe.sprayMap.map(({ fragranceId }, index) => {
            const bottle = bottles.get(fragranceId);
            return bottle && (
              <span key={fragranceId} className={cn(
                "relative aspect-[.66] min-w-0 rounded-xl [&_svg]:p-0",
                recipe.sprayMap.length === 2 ? "w-[57%]" : "w-[43%]",
                index > 0 && "-mb-2 -ml-[16%]",
                bottle.photo && "overflow-hidden border-2 border-card",
              )}>
                <BottleImage bottle={bottle} />
              </span>
            );
          })}
        </span>
      </button>
      <RecipeSheet
        open={open && savedId !== undefined}
        onClose={() => setOpen(false)}
        recipe={recipe}
        bottles={bottles}
        savedId={savedId ?? undefined}
      />
    </>
  );
}

export const Today = memo(function Today({ wardrobe, weather }: { wardrobe: Fragrance[]; weather: Weather }) {
  const bottles = useMemo(() => new Map(wardrobe.map((bottle) => [bottle.id, bottle])), [wardrobe]);
  const recipe = useMemo(() => recommendLayers(wardrobe, { weather, occasion: "casual" })[0], [wardrobe, weather]);
  return (
    <section aria-label="Today’s wardrobe" className="surface grid grid-cols-1 overflow-hidden rounded-3xl md:grid-cols-[1.6fr_1fr]">
      {recipe ? (
        <Suggestion key={recipeKey(recipe)} recipe={recipe} bottles={bottles} />
      ) : (
        <div className="p-5">
          <h2 className="flex items-center gap-2 font-semibold"><FlaskConical size={17} aria-hidden />Layer Lab</h2>
          <p className="mt-1 text-sm text-secondary">You need two bottles with fragrance left for a spray map. Add a bottle or update a fill level below.</p>
        </div>
      )}
      <LastWorn bottles={bottles} />
    </section>
  );
});
