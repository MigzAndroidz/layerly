import { ArrowRight, Bookmark, Check, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { createLayeringCombo, deleteLayeringCombo } from "@/lib/db";
import type { Fragrance, LayeringComboInput, Occasion, SprayStep, Weather } from "@/lib/schemas";

export const weatherLabels: Record<Weather, string> = {
  hot_humid: "Hot & humid", hot_dry: "Hot & dry", warm: "Warm",
  mild: "Mild", cool: "Cool", cold: "Cold", rainy: "Rainy",
};
export const occasionLabels: Record<Occasion, string> = {
  casual: "Casual", office: "Office", date: "Date", formal: "Formal", night_out: "Night out", gym: "Gym",
};

type Bottles = ReadonlyMap<string, Fragrance>;

function dose(steps: SprayStep[], bottles: Bottles) {
  let sprays = 0;
  let dabs = 0;
  for (const step of steps) {
    if (bottles.get(step.fragranceId)?.concentration === "Oil") dabs += step.sprays;
    else sprays += step.sprays;
  }
  return [
    sprays && `${sprays} spray${sprays === 1 ? "" : "s"}`,
    dabs && `${dabs} dab${dabs === 1 ? "" : "s"}`,
  ].filter(Boolean).join(" + ");
}

function Match({ score }: { score: number }) {
  return (
    <span className="relative grid size-[5.5rem] shrink-0 place-content-center text-center">
      <svg className="absolute inset-0" aria-hidden viewBox="0 0 100 100" fill="none" stroke="currentColor">
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse
            key={i} cx="50" cy="50" rx="48" ry="35"
            transform={`rotate(${i * 7 - 72} 50 50)`} opacity={0.12 + i * 0.045} strokeWidth=".8"
          />
        ))}
      </svg>
      <span className="text-xl leading-6 font-semibold tracking-tight">{score}%</span>
      <span className="text-xs text-secondary">match</span>
    </span>
  );
}

export function RecipeCard({ recipe, bottles, saved, showContext, onOpen }: {
  recipe: LayeringComboInput;
  bottles: Bottles;
  saved: boolean;
  showContext: boolean;
  onOpen: () => void;
}) {
  const { weather, occasion, sprayMap, warnings } = recipe;
  const empty = sprayMap.some((step) => !bottles.get(step.fragranceId)?.remainingPct);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="flex w-full min-w-0 flex-col rounded-3xl border border-hairline bg-card px-5 pt-4 text-left transition hover:border-muted active:scale-[.985]"
      onClick={onOpen}
    >
      <span className="flex w-full items-center justify-between gap-2 text-sm font-medium text-secondary">
        {showContext ? `${weatherLabels[weather]} · ${occasionLabels[occasion]}` :
          `${sprayMap.length} layers · ${dose(sprayMap, bottles)}`}
        {saved && <span><Bookmark size={16} fill="currentColor" aria-hidden /><span className="sr-only">Saved</span></span>}
      </span>
      <span className="my-5 flex w-full flex-1 items-center justify-between gap-3">
        <span className="grid min-w-0 gap-3">
          {sprayMap.map(({ fragranceId }) => {
            const bottle = bottles.get(fragranceId);
            return (
              <span key={fragranceId} className="grid min-w-0 gap-0.5">
                <span className="truncate text-lg leading-tight font-semibold tracking-tight">{bottle?.name}</span>
                <span className="flex min-w-0 gap-1 text-[.8125rem] text-secondary">
                  <span className="truncate">{bottle?.brand}</span>
                  <span className="shrink-0">· {bottle?.concentration}</span>
                </span>
              </span>
            );
          })}
        </span>
        <Match score={recipe.score} />
      </span>
      <span className="flex min-h-13 w-full items-center gap-2 border-t border-hairline text-sm font-semibold">
        {warnings.length > 0 || empty ? (
          <><TriangleAlert size={16} aria-hidden />{empty ? "Empty bottle" : "Possible clash"}</>
        ) : "View spray map"}
        <ArrowRight size={19} className="ml-auto" aria-hidden />
      </span>
    </button>
  );
}

// Back view: the numbered points line up with the ordered instructions below.
const points: Record<string, number[][]> = {
  "Nape of neck": [[74, 35]],
  "Left inner elbow": [[32, 84]],
  "Right inner wrist": [[128, 118]],
  "Both wrists": [[20, 118], [128, 118]],
};

function PulseMap({ steps }: { steps: SprayStep[] }) {
  // Backups can contain free-form placements. Never guess their coordinates.
  if (!steps.every(({ placement }) => Object.hasOwn(points, placement))) return null;
  return (
    <svg aria-hidden viewBox="0 0 148 134" fill="none" className="h-36 max-w-1/2 shrink-0">
      <g stroke="currentColor" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round">
        <path d="M67 37c0-6-6-9-6-20 0-9 5-14 13-14s13 5 13 14c0 11-6 14-6 20" />
        <path d="M67 37c-6 7-22 4-27 16L27 84l-13 39m67-86c6 7 22 4 27 16l13 31 13 39" />
        <path d="m25 125 13-37 10-22c0 25 12 28 3 59m72 0-13-37-10-22c0 25-12 28-3 59" />
        <path opacity=".45" d="M74 49v53M52 57q10 2 13 12m31-12q-10 2-13 12" />
      </g>
      {steps.map(({ placement, order }) => points[placement].map(([x, y]) => (
        <g key={`${order}-${x}`} transform={`translate(${x} ${y})`}>
          <circle r="13" fill="currentColor" opacity=".15" />
          <circle r="9" fill="currentColor" />
          <text y="3.5" textAnchor="middle" fontSize="11" fontWeight="bold" fill="var(--inverse)">{order}</text>
        </g>
      )))}
    </svg>
  );
}

function RecipeActions({ recipe, savedId, onClose }: {
  recipe: LayeringComboInput;
  savedId?: string;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function submit() {
    setError(false);
    setPending(true);
    try {
      if (savedId) {
        await deleteLayeringCombo(savedId);
        onClose();
      } else {
        // Keep Save disabled until the live query supplies the new saved ID.
        await createLayeringCombo(recipe);
      }
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <>
      {error && <p role="alert" className="mb-3 text-sm">Couldn’t update this recipe. Check device storage and try again.</p>}
      {savedId && confirm ? (
        <>
          <p className="mb-3 text-center">Remove this saved recipe?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={pending} variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button disabled={pending} onClick={submit}>Remove</Button>
          </div>
        </>
      ) : savedId ? (
        <div className="flex items-center gap-3">
          <Button iconOnly variant="secondary" aria-label="Remove saved recipe" onClick={() => setConfirm(true)}>
            <Trash2 size={18} aria-hidden />
          </Button>
          <span role="status" className="flex items-center gap-1.5 text-sm font-medium">
            <Check size={17} aria-hidden /> Saved
          </span>
          <Button className="ml-auto min-w-28" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <Button disabled={pending} className="w-full" onClick={submit}>
          <Bookmark size={18} aria-hidden />{pending ? "Saving…" : "Save Combo"}
        </Button>
      )}
    </>
  );
}

export function RecipeSheet({ open, onClose, recipe, bottles, savedId }: {
  open: boolean;
  onClose: () => void;
  recipe?: LayeringComboInput;
  bottles: Bottles;
  savedId?: string;
}) {
  return (
    <Sheet
      title="Spray map"
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      footer={recipe && <RecipeActions key={savedId} recipe={recipe} savedId={savedId} onClose={onClose} />}
    >
      {recipe && (
        <>
          <div className="flex items-center justify-between rounded-3xl bg-card px-5 py-2">
            <div className="text-sm text-secondary">
              <p className="mb-2 text-lg font-semibold tracking-tight text-primary">{recipe.score}% match</p>
              <p>{weatherLabels[recipe.weather]}</p>
              <p>{occasionLabels[recipe.occasion]}</p>
              <p>{dose(recipe.sprayMap, bottles)}</p>
            </div>
            <PulseMap steps={recipe.sprayMap} />
          </div>
          {recipe.warnings.length > 0 && (
            <div className="mt-4 rounded-2xl border border-muted px-4 py-3 text-sm wrap-anywhere">
              <h3 className="flex items-center gap-2 font-semibold"><TriangleAlert size={17} aria-hidden />Possible clash</h3>
              {recipe.warnings.map((warning, index) => <p key={index} className="mt-1">{warning}</p>)}
            </div>
          )}
          <ol className="mt-1 divide-y divide-hairline">
            {recipe.sprayMap.map((step) => {
              const { order, fragranceId, placement, rationale } = step;
              const bottle = bottles.get(fragranceId);
              return (
                <li key={fragranceId} className="flex gap-3 py-4 text-sm wrap-anywhere last:pb-0">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary font-semibold text-inverse">{order}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{bottle?.name}</h3>
                    <p className="text-secondary">{bottle?.brand} · {bottle?.concentration}{!bottle?.remainingPct && " · Empty"}</p>
                    <p className="mt-2 font-semibold">{dose([step], bottles)} · {placement}</p>
                    <p className="mt-1 text-secondary">{rationale}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Sheet>
  );
}
