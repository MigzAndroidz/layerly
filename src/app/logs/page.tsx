"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Clock3, Moon, Pencil, Plus, SprayCan, Star, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WearCharts } from "@/components/charts";
import { WearSheet } from "@/components/logs/wear-sheet";
import { formatMl, localMinute, occasionLabels, weatherLabels } from "@/components/logs/wear";
import { Button, EmptyState, Page, SegmentedControl, Skeleton } from "@/components/ui";
import { db } from "@/lib/db";
import type { Fragrance, WearLog } from "@/lib/schemas";

const filters = [
  { value: "all", label: "All wears" },
  { value: "SOTD", label: "SOTD" },
  { value: "SOTN", label: "SOTN" },
] as const;

const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function WearRow({ log, bottle, onEdit }: { log: WearLog; bottle?: Fragrance; onEdit: () => void }) {
  const PeriodIcon = log.period === "SOTD" ? Sun : Moon;
  const wornAt = new Date(log.wornAt);
  const tags = [
    log.weather && weatherLabels[log.weather],
    log.occasion && occasionLabels[log.occasion],
    log.mlPerSpray !== undefined && `${formatMl(log.deductedMl)} deducted`,
  ].filter(Boolean);
  return (
    <li className="surface relative min-w-0 p-4 sm:p-5">
      <div className="flex items-center gap-2 pr-10 text-sm font-medium">
        <PeriodIcon size={17} aria-hidden />
        {log.period}
        <time className="text-secondary" dateTime={log.wornAt}>{timeLabel.format(wornAt)}</time>
      </div>
      <h3 className="mt-3 pr-10 text-xl leading-tight font-semibold tracking-tight wrap-anywhere">
        {bottle?.name ?? "Unknown fragrance"}
      </h3>
      {bottle && <p className="mt-0.5 text-sm text-secondary wrap-anywhere">{bottle.brand} · {bottle.concentration}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <SprayCan size={16} aria-hidden />{log.sprays} {log.sprays === 1 ? "spray" : "sprays"}
        </span>
        {log.rating !== undefined && (
          <span className="inline-flex items-center gap-1.5">
            <Star size={15} fill="currentColor" aria-hidden />{log.rating}/5
          </span>
        )}
        {log.longevityHours !== undefined && (
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={16} aria-hidden />{log.longevityHours} h
          </span>
        )}
      </div>
      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => <span key={String(tag)} className="rounded-full bg-pill px-3 py-1 text-xs">{tag}</span>)}
        </div>
      )}
      {log.notes && <p className="mt-3 line-clamp-3 text-sm whitespace-pre-wrap text-secondary wrap-anywhere">{log.notes}</p>}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Edit wear of ${bottle?.name ?? "fragrance"}, ${dateLabel.format(wornAt)} at ${timeLabel.format(wornAt)}`}
        className="absolute inset-0 rounded-[var(--radius-card)] transition-colors hover:bg-primary/5 active:bg-primary/10"
        onClick={onEdit}
      >
        <span className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-pill text-primary">
          <Pencil size={17} strokeWidth={2.25} aria-hidden />
        </span>
      </button>
    </li>
  );
}

export default function LogsPage() {
  const data = useLiveQuery(async () => {
    const [logs, bottles] = await Promise.all([
      db.wear_logs.orderBy("wornAt").reverse().toArray(),
      db.fragrances.orderBy("name").toArray(),
    ]);
    return { logs, bottles };
  });
  const [filter, setFilter] = useState<"all" | WearLog["period"]>("all");
  const [editor, setEditor] = useState<{ open: boolean; session: number; log?: WearLog }>({ open: false, session: 0 });
  function startWear(log?: WearLog) {
    setEditor((previous) => ({ open: true, session: previous.session + 1, log }));
  }
  function close() {
    setEditor((previous) => ({ ...previous, open: false }));
  }

  if (!data) {
    return (
      <Page title="Logs">
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading wears…</span>
          <Skeleton className="h-12" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="surface h-48" />
          <Skeleton className="surface h-48" />
        </div>
      </Page>
    );
  }

  const { logs, bottles } = data;
  const byId = new Map(bottles.map((bottle) => [bottle.id, bottle]));
  const visibleLogs = logs.filter((log) => filter === "all" || log.period === filter);
  const days = new Map<string, WearLog[]>();
  for (const log of visibleLogs) {
    const day = localMinute(log.wornAt).slice(0, 10);
    const group = days.get(day);
    if (group) group.push(log);
    else days.set(day, [log]);
  }

  return (
    <Page
      title="Logs"
      subtitle={logs.length ? `${logs.length} ${logs.length === 1 ? "wear" : "wears"} · Newest first` : undefined}
      actions={bottles.length > 0 && <Button onClick={() => startWear()}><Plus size={18} aria-hidden />Quick log</Button>}
    >
      {!bottles.length ? (
        <EmptyState
          title="Start with a bottle"
          description="Add a fragrance to your wardrobe to log your first wear."
          action={<Link href="/wardrobe" className="button">Open Wardrobe</Link>}
        />
      ) : !logs.length ? (
        <EmptyState
          title="No wears yet"
          description="Record your scent of the day or night. Come back later to rate it and note how long it lasted."
          action={<Button onClick={() => startWear()}>Log your first wear</Button>}
        />
      ) : (
        <>
          <SegmentedControl label="Filter wears" className="mb-1 max-w-md" options={filters} value={filter} onChange={setFilter} />
          {visibleLogs.length > 0 && <WearCharts logs={visibleLogs} bottles={bottles} />}
          {!days.size && (
            <EmptyState
              title={`No ${filter === "SOTD" ? "daytime" : "nighttime"} wears`}
              description="Try another filter to see the rest of your history."
              action={<Button onClick={() => setFilter("all")}>Show all wears</Button>}
            />
          )}
          {Array.from(days, ([day, entries]) => (
            <section key={day} className="mt-7 grid items-start gap-3 md:grid-cols-[12rem_1fr]">
              <h2 className="text-sm font-semibold text-secondary md:pt-6">
                <time dateTime={day}>{dateLabel.format(new Date(entries[0].wornAt))}</time>
              </h2>
              <ol className="grid min-w-0 gap-3">
                {entries.map((log) => (
                  <WearRow key={log.id} log={log} bottle={byId.get(log.fragranceId)} onEdit={() => startWear(log)} />
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
      <WearSheet
        {...editor}
        bottles={bottles}
        onClose={close}
        onSaved={(period) => {
          if (period !== filter) setFilter("all");
          close();
        }}
      />
    </Page>
  );
}
