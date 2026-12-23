import { Camera, X } from "lucide-react";
import { useRef, useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui";
import { compressPhoto } from "@/lib/photo-compressor";
import { CONCENTRATIONS, SEASONS, type Concentration, type Fragrance, type FragranceInput } from "@/lib/schemas";
import { BottleImage } from "./artwork";
import { initialFill, readBottleInput } from "./bottle-input";

export const field = "mt-1.5 block min-h-12 w-full min-w-0 rounded-2xl bg-pill px-3 font-normal text-primary placeholder:text-secondary";
const tagFields = [
  ["accords", "Accords", "Woody, citrus"],
  ["topNotes", "Top notes", "Bergamot, pepper"],
  ["heartNotes", "Heart notes", "Iris, rose"],
  ["baseNotes", "Base notes", "Cedar, musk"],
] as const;

type EditorProps = {
  bottle?: Fragrance;
  onSave: (input: FragranceInput) => void;
  onCompress: (busy: boolean) => void;
  onError: (error: string) => void;
};

export function BottleEditor({ bottle, onSave, onCompress, onError }: EditorProps) {
  const upload = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(bottle?.photo);
  const [concentration, setConcentration] = useState<Concentration>(bottle?.concentration ?? "EDP");
  const [remaining, setRemaining] = useState(initialFill(bottle));
  const [clone, setClone] = useState(bottle?.isClone ?? false);

  async function choosePhoto(file: File) {
    onCompress(true);
    onError("");
    try {
      setPhoto(await compressPhoto(file));
    } catch (error) {
      onError(error instanceof Error ? error.message : "Couldn’t load this photo.");
    } finally {
      onCompress(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readBottleInput(new FormData(event.currentTarget), photo, bottle);
    if (!result.success) {
      const key = result.error.issues[0].path[0];
      const control = event.currentTarget.elements.namedItem(String(key));
      if (control instanceof HTMLElement) control.focus();
      const tag = tagFields.find(([name]) => name === key);
      if (tag) onError(`${tag[1]}: use up to 64 entries of 120 characters each.`);
      else if (key === "volumeMl") onError("Volume must be above zero and at most 10,000 mL.");
      else onError("Check the brand and fragrance name.");
      return;
    }
    onSave(result.data);
  }

  return (
    <form id="bottle-form" onSubmit={submit} className="space-y-4 text-sm font-medium">
      <div className="flex items-center gap-4">
        <div className="size-24 shrink-0 overflow-hidden rounded-2xl bg-pill">
          <BottleImage bottle={{ photo, concentration }} />
        </div>
        <div>
          <input
            ref={upload}
            hidden
            type="file"
            accept="image/*"
            aria-label="Bottle photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void choosePhoto(file);
            }}
          />
          <Button variant="secondary" className="px-4 text-sm" onClick={() => upload.current?.click()}>
            <Camera size={17} aria-hidden /> {photo ? "Change photo" : "Add photo"}
          </Button>
          {photo ? (
            <Button variant="ghost" className="flex px-2 text-sm text-secondary" onClick={() => { setPhoto(undefined); onError(""); }}>
              <X size={15} aria-hidden /> Remove photo
            </Button>
          ) : (
            <p className="mt-2 text-xs font-normal text-secondary">Optional · Stored on this device</p>
          )}
        </div>
      </div>
      <label className="block">
        Brand
        <input name="brand" className={field} defaultValue={bottle?.brand} required maxLength={120} autoComplete="off" />
      </label>
      <label className="block">
        Fragrance name
        <input name="name" className={field} defaultValue={bottle?.name} required maxLength={120} autoComplete="off" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Concentration
          <select
            name="concentration" className={field} value={concentration}
            onChange={(event) => setConcentration(CONCENTRATIONS[event.target.selectedIndex])}
          >
            {CONCENTRATIONS.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Volume (mL)
          <input name="volumeMl" type="number" inputMode="decimal" step="any" min="0" max="10000" className={field} defaultValue={bottle?.volumeMl ?? 100} required />
        </label>
      </div>
      <div>
        <label className="flex items-center justify-between">
          Remaining (%)
          <input
            name="remainingPct" type="number" inputMode="decimal" step="any" min="0" max="100" required
            className="min-h-11 w-24 rounded-xl bg-pill px-2 text-center" value={remaining}
            onChange={(event) => setRemaining(event.target.value)}
          />
        </label>
        <input
          data-vaul-no-drag
          type="range" aria-label="Adjust remaining percentage" min="0" max="100" value={remaining || 0}
          onChange={(event) => setRemaining(event.target.value)}
          className="h-11 w-full cursor-pointer accent-primary"
        />
      </div>
      <label className="block">
        Batch code <span className="text-secondary">(optional)</span>
        <input name="batchCode" className={field} maxLength={120} defaultValue={bottle?.batchCode} />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        This is a clone
        <input
          type="checkbox" name="isClone" checked={clone} onChange={(event) => setClone(event.target.checked)}
          className="size-6 cursor-pointer accent-primary"
        />
      </label>
      <label hidden={!clone} className="block">
        Inspired by
        <input name="inspiredBy" className={field} maxLength={240} defaultValue={bottle?.inspiredBy} />
      </label>
      <div className="border-t border-hairline pt-5">
        <h3 className="text-lg font-semibold tracking-tight">Scent profile</h3>
        <p id="notes-tip" className="font-normal text-secondary">Optional. Separate entries with commas.</p>
      </div>
      {tagFields.map(([key, title, placeholder]) => (
        <label key={key} className="block">
          {title}
          <input
            name={key} className={field} aria-describedby="notes-tip" placeholder={placeholder}
            defaultValue={bottle?.[key].join(", ")}
          />
        </label>
      ))}
      <fieldset className="flex min-w-0 flex-wrap gap-1.5">
        <legend className="mb-2">Seasons</legend>
        {SEASONS.map((season) => (
          <label key={season} className="cursor-pointer">
            <input type="checkbox" className="peer sr-only" name="seasons" value={season} defaultChecked={bottle?.seasons.includes(season)} />
            <span className="flex min-h-11 items-center rounded-full bg-pill px-2.5 capitalize peer-checked:bg-primary peer-checked:text-inverse peer-focus-visible:outline">
              {season}
            </span>
          </label>
        ))}
      </fieldset>
    </form>
  );
}
