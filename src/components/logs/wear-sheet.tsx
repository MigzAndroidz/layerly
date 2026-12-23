"use client";

import { Minus, Plus, Star, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, SegmentedControl, Sheet } from "@/components/ui";
import { createWearLog, deleteWearLog, updateWearLog } from "@/lib/db";
import { parseQuickLog, type QuickLog } from "@/lib/quick-parser";
import {
  MAX_ML_PER_SPRAY, MIN_ML_PER_SPRAY, OCCASIONS, WEATHER,
  wearLogEditSchema, wearLogInputSchema,
  type Fragrance, type WearLog,
} from "@/lib/schemas";
import { formatMl, localMinute, occasionLabels, weatherLabels, wearTimestamp } from "./wear";

const label = "grid min-w-0 gap-2 text-sm font-medium";
const field = "min-h-12 w-full min-w-0 rounded-2xl border border-hairline bg-pill px-3 font-normal text-primary";
const periods = [
  { value: "SOTD", label: "SOTD · Day" },
  { value: "SOTN", label: "SOTN · Night" },
] as const;

type Props = {
  open: boolean;
  session: number;
  log?: WearLog;
  bottles: Fragrance[];
  onClose: () => void;
  onSaved: (period: WearLog["period"]) => void;
};

function bottleLabel(bottle: Fragrance) {
  const batch = bottle.batchCode ? ` · ${bottle.batchCode}` : "";
  return `${bottle.name} · ${bottle.brand} · ${bottle.concentration} · ${bottle.volumeMl} ml${batch} · ${Math.round(bottle.remainingPct)}% left`;
}

function VolumeControl({ bottle, sprays }: { bottle?: Fragrance; sprays: string }) {
  const [deduct, setDeduct] = useState(false);
  const [rate, setRate] = useState(MIN_ML_PER_SPRAY);
  const available = bottle ? bottle.volumeMl * bottle.remainingPct / 100 : 0;
  const amount = Math.min(available, Math.max(0, Number(sprays)) * rate);
  return (
    <div className="rounded-2xl border border-hairline px-4 py-2 text-sm">
      <label className="flex min-h-12 cursor-pointer items-center justify-between gap-2 font-medium">
        Deduct from this bottle
        <input
          type="checkbox"
          name="deduct"
          checked={deduct}
          onChange={(event) => setDeduct(event.target.checked)}
          disabled={!bottle}
          className="size-6 accent-primary"
        />
      </label>
      {deduct && bottle && (
        <>
          <label className="flex items-center justify-between gap-2">
            <span>
              ml per spray
              <span className="block text-secondary">{MIN_ML_PER_SPRAY}–{MAX_ML_PER_SPRAY}</span>
            </span>
            <input
              className={`${field} max-w-28 text-center`}
              name="mlPerSpray" type="number" inputMode="decimal" required
              min={MIN_ML_PER_SPRAY} max={MAX_ML_PER_SPRAY} step="0.001"
              defaultValue={rate}
              onChange={(event) => setRate(Number(event.target.value))}
            />
          </label>
          <p className="mt-2 mb-1 text-secondary" aria-live="polite">
            {rate >= MIN_ML_PER_SPRAY && rate <= MAX_ML_PER_SPRAY
              ? `${formatMl(amount)} of ${formatMl(available)} remaining will be deducted.`
              : `Use ${MIN_ML_PER_SPRAY}–${MAX_ML_PER_SPRAY} ml per spray.`}
          </p>
        </>
      )}
    </div>
  );
}

function WearForm({ log, bottles, onSaved, busy, setBusy, setError }: Pick<Props, "log" | "bottles" | "onSaved"> & {
  busy: boolean;
  setBusy: (value: boolean) => void;
  setError: (value: string) => void;
}) {
  const [original] = useState(() => log?.wornAt ?? new Date().toISOString());
  const hour = new Date(original).getHours();
  const initialPeriod = log?.period ?? (hour >= 6 && hour < 18 ? "SOTD" : "SOTN");
  const [quick, setQuick] = useState<QuickLog>();
  const [fragranceId, setFragranceId] = useState(log?.fragranceId ?? "");
  const [period, setPeriod] = useState<WearLog["period"]>(initialPeriod);
  const [sprays, setSprays] = useState(String(log?.sprays ?? 1));
  const [rating, setRating] = useState(log?.rating);
  const [hours, setHours] = useState(String(log?.longevityHours ?? ""));
  const [weather, setWeather] = useState<string>(log?.weather ?? "");
  const [occasion, setOccasion] = useState<string>(log?.occasion ?? "");
  const bottle = bottles.find(({ id }) => id === fragranceId);
  const matches = new Set(quick?.candidates);
  const ambiguous = matches.size > 1;
  const parsedDetails = [
    quick?.draft.weather && weatherLabels[quick.draft.weather],
    quick?.draft.occasion && occasionLabels[quick.draft.occasion],
    quick?.draft.rating && `${quick.draft.rating}/5`,
    quick?.draft.longevityHours !== undefined && `${quick.draft.longevityHours} h`,
  ].filter(Boolean).join(" · ");

  function fillDraft(sentence: string) {
    const parsed = parseQuickLog(sentence, bottles);
    const { draft } = parsed;
    setError("");
    setQuick(sentence.trim() ? parsed : undefined);
    setFragranceId(draft.fragranceId ?? "");
    // Leave manually entered details alone when neither sentence mentions them.
    const previous = quick?.draft;
    if (draft.sprays || previous?.sprays) setSprays(String(draft.sprays ?? 1));
    if (draft.period || previous?.period) setPeriod(draft.period ?? initialPeriod);
    if (draft.weather || previous?.weather) setWeather(draft.weather ?? "");
    if (draft.occasion || previous?.occasion) setOccasion(draft.occasion ?? "");
    if (draft.rating || previous?.rating) setRating(draft.rating);
    if (draft.longevityHours !== undefined || previous?.longevityHours !== undefined) {
      setHours(String(draft.longevityHours ?? ""));
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (quick?.errors.length) return setError("Correct the quick entry or clear it to enter details manually.");
    if (!bottle) return setError("Choose a bottle from your wardrobe.");
    const form = new FormData(event.currentTarget);
    const wornAt = wearTimestamp(String(form.get("wornAt")), original);
    if (!wornAt) return setError("Choose a valid local date and time.");
    const result = (log ? wearLogEditSchema : wearLogInputSchema).safeParse({
      fragranceId, period, wornAt, sprays: Number(sprays), rating,
      longevityHours: hours === "" ? undefined : Number(hours),
      weather: weather || undefined, occasion: occasion || undefined,
      notes: form.get("notes") || undefined,
      ...(!log && form.has("deduct") && { mlPerSpray: Number(form.get("mlPerSpray")) }),
    });
    if (!result.success) return setError("Check the wear details and try again.");
    setBusy(true);
    setError("");
    try {
      if (log) await updateWearLog(log.id, result.data);
      else await createWearLog(result.data);
      onSaved(period);
    } catch {
      setError("Couldn’t save this wear. Check that the bottle still exists and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="wear-form" onSubmit={save}>
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        {!log && (
          <div>
            <label className={label}>
              Describe your wear
              <input
                type="search"
                className={field}
                placeholder={`${bottles[0]?.name ?? "Aventus"} 4 sprays hot`}
                maxLength={300}
                autoComplete="off"
                onChange={(event) => fillDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.querySelector("select")?.focus();
                  }
                }}
              />
            </label>
            <p className="mt-2 text-sm text-secondary" role="status">
              {!quick ? "Type a quick entry or fill in the fields below."
                : quick.errors.length ? quick.errors.join(" ")
                : bottle ? (parsedDetails ? `Detected: ${parsedDetails}` : "Review the details below before saving.")
                : ambiguous ? `${matches.size} matches. Choose a bottle below.`
                : "No matching bottle. Choose one below."}
            </p>
          </div>
        )}
        <label className={label}>
          Bottle
          <select
            className={field}
            required
            value={bottle?.id ?? ""}
            onChange={(event) => setFragranceId(event.target.value)}
          >
            <option value="" disabled>Choose a bottle</option>
            {ambiguous && (
              <optgroup label="Matches">
                {bottles.filter(({ id }) => matches.has(id)).map((item) => (
                  <option key={item.id} value={item.id}>{bottleLabel(item)}</option>
                ))}
              </optgroup>
            )}
            {bottles.filter(({ id }) => !ambiguous || !matches.has(id)).map((item) => (
              <option key={item.id} value={item.id}>{bottleLabel(item)}</option>
            ))}
          </select>
        </label>
        <SegmentedControl label="Wear period" options={periods} value={period} onChange={setPeriod} />
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="sprays" className="text-sm font-medium">Sprays</label>
          <div className="flex items-center gap-2">
            <Button variant="secondary" iconOnly aria-label="One fewer spray" disabled={Number(sprays) <= 1}
              onClick={() => setSprays(String(Number(sprays) - 1))}><Minus size={18} aria-hidden /></Button>
            <input
              className={`${field} max-w-16 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
              id="sprays" type="number" inputMode="numeric" required
              value={sprays} onChange={(event) => setSprays(event.target.value)}
              min={1} max={100} step={1}
            />
            <Button variant="secondary" iconOnly aria-label="One more spray" disabled={Number(sprays) >= 100}
              onClick={() => setSprays(String(Number(sprays) + 1))}><Plus size={18} aria-hidden /></Button>
          </div>
        </div>
        {log ? (
          <p className="text-sm text-secondary">
            {log.mlPerSpray !== undefined && `${formatMl(log.deductedMl)} deducted when logged. `}
            Editing or deleting a wear won’t change bottle levels.
          </p>
        ) : (
          <VolumeControl key={bottle?.id ?? ""} bottle={bottle} sprays={sprays} />
        )}
        <label className={label}>
          Worn at
          <input name="wornAt" type="datetime-local" className={field} required defaultValue={localMinute(original)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Weather
            <select className={field} value={weather} onChange={(event) => setWeather(event.target.value)}>
              <option value="">None</option>
              {WEATHER.map((key) => <option key={key} value={key}>{weatherLabels[key]}</option>)}
            </select>
          </label>
          <label className={label}>
            Occasion
            <select className={field} value={occasion} onChange={(event) => setOccasion(event.target.value)}>
              <option value="">None</option>
              {OCCASIONS.map((key) => <option key={key} value={key}>{occasionLabels[key]}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1" role="group" aria-label="Rating">
          <span className="text-sm font-medium">Rating{rating && ` · ${rating}/5`}</span>
          <div className="flex">
            {[1, 2, 3, 4, 5].map((value) => (
              <Button key={value} variant="ghost" iconOnly aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                aria-pressed={rating === value} onClick={() => setRating(rating === value ? undefined : value)}>
                <Star size={24} strokeWidth={1.5} fill={rating && rating >= value ? "currentColor" : "none"} aria-hidden />
              </Button>
            ))}
          </div>
        </div>
        <label className={label}>
          Longevity (hours)
          <input className={field} type="number" inputMode="decimal" min={0} max={168} step="any"
            value={hours} onChange={(event) => setHours(event.target.value)} placeholder="Add later" />
        </label>
        <label className={label}>
          Notes
          <textarea name="notes" className={`${field} py-3`} rows={3} maxLength={2000}
            defaultValue={log?.notes} placeholder="How did it wear?" />
        </label>
      </fieldset>
    </form>
  );
}

export function WearSheet({ open, session, log, bottles, onSaved, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setConfirming(false);
    setError("");
    onClose();
  }

  async function remove() {
    if (busy || !log) return;
    setBusy(true);
    try {
      await deleteWearLog(log.id);
      close();
    } catch {
      setError("Couldn’t delete this wear. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => { if (!next && !busy) close(); }}
      title={log ? "Edit wear" : "Quick log"}
      footer={
        <>
          {error && <p className="mb-3 text-sm" role="alert">{error}</p>}
          {confirming ? (
            <>
              <p className="mb-3 text-sm">Delete this wear? This can’t be undone. Bottle levels won’t change.</p>
              <div className="flex gap-3">
                <Button className="flex-1" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
                <Button className="flex-1" disabled={busy} onClick={remove}>Delete wear</Button>
              </div>
            </>
          ) : (
            <div className="flex gap-3">
              {log && (
                <Button variant="secondary" iconOnly aria-label="Delete wear" disabled={busy} onClick={() => setConfirming(true)}>
                  <Trash2 size={18} aria-hidden />
                </Button>
              )}
              <Button form="wear-form" type="submit" className="flex-1" disabled={busy}>
                {busy ? "Saving…" : log ? "Save changes" : "Save wear"}
              </Button>
            </div>
          )}
        </>
      }
    >
      {/* Never reuse a previous opt-in, even if reopened during Vaul’s exit animation. */}
      <WearForm key={session} log={log} bottles={bottles} onSaved={onSaved}
        busy={busy || confirming} setBusy={setBusy} setError={setError} />
    </Sheet>
  );
}
