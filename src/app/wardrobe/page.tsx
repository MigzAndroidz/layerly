"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search, SearchX, X } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { useWeather, WeatherPill } from "@/components/layer-lab/context-pill";
import { Greeting } from "@/components/profile";
import { Button, cn, EmptyState, Page, Skeleton } from "@/components/ui";
import { BottleImage, StillLife } from "@/components/wardrobe/artwork";
import { BottleSheet, type Panel } from "@/components/wardrobe/bottle-sheet";
import { accordFilters, emptyFilters, filterBottles, formatGridFill } from "@/components/wardrobe/collection";
import { WardrobeChart } from "@/components/charts";
import { Today } from "@/components/wardrobe/today";
import { db } from "@/lib/db";
import type { Fragrance } from "@/lib/schemas";

const BottleCard = memo(function BottleCard({ bottle, change }: { bottle: Fragrance; change: (next: Panel) => void }) {
  return (
    <button
      type="button"
      className="surface flex min-w-0 flex-col p-2 text-left transition hover:bg-pill active:scale-[.98]"
      onClick={() => change({ view: "details", bottle, open: true })}
    >
      <span className="relative block aspect-[1.4] w-full overflow-hidden rounded-[1.1rem] bg-radial-[at_50%_70%] from-primary/15 to-primary/[.025] sm:aspect-[1.2]">
        <BottleImage bottle={bottle} />
        {bottle.isClone && (
          <span className="absolute top-2 left-2 rounded-full bg-canvas/85 px-2 py-1 text-[.65rem] leading-none font-semibold backdrop-blur">
            Clone
          </span>
        )}
      </span>
      <span className="flex w-full grow flex-col px-1.5 pt-2 pb-1.5 sm:px-2.5 sm:pt-3">
        <span className="truncate text-[.6875rem] font-semibold tracking-widest text-secondary uppercase">{bottle.brand}</span>
        <span className="mt-0.5 mb-3 line-clamp-2 text-[1.0625rem] leading-5 font-semibold tracking-tight wrap-anywhere sm:text-lg">{bottle.name}</span>
        <span className="mt-auto flex items-center justify-between gap-1 text-xs font-medium text-secondary">
          {bottle.concentration}
          <span className="text-primary">{formatGridFill(bottle.remainingPct)}<span className="sr-only"> remaining</span></span>
        </span>
        <span className="fill-meter mt-2">
          <span style={{ width: `${bottle.remainingPct}%` }} />
        </span>
      </span>
    </button>
  );
});

function Filter({ label, active, toggle }: { label: string; active: boolean; toggle: () => void }) {
  return (
    <button type="button" aria-pressed={active} className="shrink-0 rounded-full py-1 focus-visible:-outline-offset-1" onClick={toggle}>
      <span className={cn("filter-chip block max-w-52 truncate rounded-full border px-4 py-2 text-sm font-medium transition-colors",
        active ? "border-primary bg-primary text-inverse" : "border-hairline bg-card hover:bg-pill")}>
        {label}
      </span>
    </button>
  );
}

export default function WardrobePage() {
  const bottles = useLiveQuery(() => db.fragrances.orderBy("createdAt").reverse().toArray(), []);
  const weather = useWeather();
  const [filters, setFilters] = useState(emptyFilters);
  const [panel, setPanel] = useState<Panel>({ view: "add", open: false });
  const accords = useMemo(() => bottles ? accordFilters(bottles) : [], [bottles]);
  if (!bottles) {
    return (
      <Page title="Today" showWordmark subtitle={<Greeting />}>
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading wardrobe…</span>
          <Skeleton className="surface h-56" />
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-12" />
        </div>
      </Page>
    );
  }

  const accord = accords.some(([key]) => key === filters.accord) ? filters.accord : "";
  const visible = filterBottles(bottles, { ...filters, accord });
  const add = () => setPanel({ view: "add", open: true });
  const count = `${bottles.length} ${bottles.length === 1 ? "bottle" : "bottles"}`;
  return (
    <Page
      title="Today"
      showWordmark
      subtitle={<Greeting />}
      titleAction={bottles.length > 0 && <div className="w-full sm:w-auto sm:min-w-52"><WeatherPill value={weather} caption="Set weather" /></div>}
      actions={bottles.length > 0 && <Button onClick={add}><Plus aria-hidden size={18} /> Add bottle</Button>}
    >
      {!bottles.length ? (
        <EmptyState
          artwork={<StillLife />}
          title="Start your wardrobe"
          description="Track each bottle and what you wore. Add two scents to get a pairing for the weather you choose."
          action={<Button onClick={add}><Plus aria-hidden size={19} /> Add your first bottle</Button>}
        />
      ) : (
        <>
          <Today wardrobe={bottles} weather={weather} />
          <div className="mt-3">
            <WardrobeChart bottles={bottles} />
          </div>
          <div className="mt-5 mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[1.375rem] font-bold tracking-tight">Wardrobe</h2>
            <span role="status" className="text-sm text-secondary">{visible.length === bottles.length ? count : `${visible.length} of ${count}`}</span>
          </div>
          <div className="surface flex items-center gap-3 rounded-[var(--radius-control)] pr-1 pl-4 focus-within:ring-2 focus-within:ring-primary">
            <Search aria-hidden className="shrink-0 text-secondary" size={19} />
            <input
              type="search"
              aria-label="Search wardrobe"
              placeholder="Search bottles, brands, notes"
              className="h-12 min-w-0 grow outline-none placeholder:text-secondary [&::-webkit-search-cancel-button]:hidden"
              value={filters.query}
              onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            />
            {filters.query && (
              <Button variant="ghost" iconOnly aria-label="Clear search" onClick={() => setFilters({ ...filters, query: "" })}>
                <X aria-hidden size={18} />
              </Button>
            )}
          </div>
          <div role="group" aria-label="Filter by clone and accord" className="my-1.5 flex gap-2 overflow-x-auto sm:flex-wrap">
            <Filter label="All" active={!filters.clones && !accord} toggle={() => setFilters({ ...filters, accord: "", clones: false })} />
            <Filter label="Clones" active={filters.clones} toggle={() => setFilters({ ...filters, clones: !filters.clones })} />
            {accords.map(([key, label]) => (
              <Filter key={key} label={label} active={accord === key} toggle={() => setFilters({ ...filters, accord: accord === key ? "" : key })} />
            ))}
          </div>
          {visible.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {visible.map((bottle) => (
                <BottleCard bottle={bottle} key={bottle.id} change={setPanel} />
              ))}
            </div>
          ) : (
            <EmptyState
              className="min-h-64"
              artwork={<SearchX aria-hidden className="text-secondary" size={36} />}
              title="No bottles match"
              description="Try another name, note or accord."
              action={<Button variant="secondary" onClick={() => setFilters(emptyFilters)}>Clear filters</Button>}
            />
          )}
        </>
      )}
      <BottleSheet
        panel={panel}
        change={setPanel}
        bottles={bottles}
        onAdded={() => {
          setFilters(emptyFilters);
          window.scrollTo(0, 0);
        }}
      />
    </Page>
  );
}
