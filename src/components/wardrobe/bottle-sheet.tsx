import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useRef, useState, type SubmitEvent } from "react";
import { Button, Sheet } from "@/components/ui";
import { addMaturationNote, createFragrance, deleteFragrance, updateFragrance } from "@/lib/db";
import { maturationNoteInputSchema, MAX_MATURATION_NOTES, type Fragrance, type FragranceInput } from "@/lib/schemas";
import { BottleImage } from "./artwork";
import { BottleEditor, field } from "./bottle-editor";
import { BottleMediaDetails } from "./bottle-media";
import { formatFill } from "./collection";
import type { BottleFile, BottlePhoto } from "@/lib/schemas";

const titles = {
  add: "Add bottle",
  details: "Bottle details",
  edit: "Edit bottle",
  checkpoint: "Add checkpoint",
  delete: "Delete bottle?",
};

export type Panel = { open: boolean } & (
  | { view: "add" }
  | { view: Exclude<keyof typeof titles, "add">; bottle: Fragrance }
);

function Details({
  bottle,
  addNote,
  removePhoto,
  removeFile,
}: {
  bottle: Fragrance;
  addNote: () => void;
  removePhoto: (photo: BottlePhoto) => void;
  removeFile: (file: BottleFile) => void;
}) {
  const notes = [...bottle.maturationNotes].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const fields = [
    ["Batch code", bottle.batchCode],
    ["Accords", bottle.accords.join(", ")],
    ["Top notes", bottle.topNotes.join(", ")],
    ["Heart notes", bottle.heartNotes.join(", ")],
    ["Base notes", bottle.baseNotes.join(", ")],
    ["Seasons", bottle.seasons.join(", ")],
  ];
  return (
    <div className="wrap-anywhere">
      <div className="flex items-center gap-4">
        <div className="h-36 w-28 shrink-0 overflow-hidden rounded-2xl border border-hairline bg-pill">
          <BottleImage bottle={bottle} />
        </div>
        <div>
          <p className="text-xs font-medium tracking-wider text-secondary uppercase">{bottle.brand}</p>
          <h3 className="mt-1 text-xl leading-tight font-semibold tracking-tight">{bottle.name}</h3>
          <p className="mt-2 text-sm text-secondary">{bottle.concentration} · {bottle.volumeMl} mL</p>
          <p className="text-sm">{formatFill(bottle.remainingPct)} remaining</p>
          <span className="fill-meter mt-2 block w-36">
            <span style={{ width: `${bottle.remainingPct}%` }} />
          </span>
          {bottle.isClone && <p className="mt-2 text-sm text-secondary">{bottle.inspiredBy ? `Clone inspired by ${bottle.inspiredBy}` : "Clone"}</p>}
        </div>
      </div>
      <dl className="mt-5 divide-y divide-hairline text-sm">
        {fields.map(([label, value]) => value && (
          <div key={label} className="grid grid-cols-[6rem_1fr] gap-2 py-3">
            <dt className="text-secondary">{label}</dt>
            <dd className="first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>
      <BottleMediaDetails
        photo={bottle.photo}
        photos={bottle.photos ?? []}
        files={bottle.files ?? []}
        onRemovePhoto={removePhoto}
        onRemoveFile={removeFile}
      />
      <div className="mt-4 flex items-center justify-between border-t border-hairline pt-5">
        <h3 className="text-lg font-semibold tracking-tight">Maturation</h3>
        <span className="text-sm text-secondary">{notes.length} / {MAX_MATURATION_NOTES}</span>
      </div>
      {!notes.length && <p className="mt-1 text-sm text-secondary">Record how the scent changes over time.</p>}
      {notes.length < MAX_MATURATION_NOTES ? (
        <Button variant="secondary" className="mt-4 w-full text-sm" onClick={addNote}>
          <Plus aria-hidden size={17} /> Add checkpoint
        </Button>
      ) : (
        <p className="mt-2 text-sm text-secondary">Limit reached: {MAX_MATURATION_NOTES} checkpoints per bottle.</p>
      )}
      <ol className="divide-y divide-hairline">
        {notes.map((note) => (
          <li key={note.id} className="py-4">
            <time dateTime={note.date} className="text-xs font-semibold text-secondary">
              {new Date(`${note.date}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "medium" })}
            </time>
            <p className="mt-1 text-sm whitespace-pre-wrap">{note.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

type SheetProps = {
  panel: Panel;
  change: (next: Panel) => void;
  bottles: Fragrance[];
  onAdded: () => void;
};

export function BottleSheet({ panel, change, bottles, onAdded }: SheetProps) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const switching = useRef(false);
  const { view } = panel;
  const original = panel.view === "add" ? undefined : panel.bottle;
  const current = bottles.find(({ id }) => id === original?.id);
  const bottle = current ?? original;
  const gone = Boolean(original && !current && !busy && panel.open);

  // Let Sheet record the opener first; move focus ourselves only between views.
  const focusView = useCallback((node: HTMLDivElement | null) => {
    if (!node || !switching.current) return;
    switching.current = false;
    node.parentElement?.scrollTo(0, 0);
    node.focus({ preventScroll: true });
  }, []);

  function close() {
    setError("");
    change({ ...panel, open: false });
  }

  function go(view: Exclude<Panel["view"], "add">) {
    if (!bottle) return;
    setError("");
    switching.current = true;
    change({ open: true, view, bottle });
  }

  async function write(action: () => Promise<unknown>, stay = false) {
    if (busy || gone) return;
    setError("");
    setBusy(view === "delete" ? "Deleting…" : "Saving…");
    try {
      await action();
      if (stay) return;
      if (view === "checkpoint") go("details");
      else {
        close();
        if (view === "add") onAdded();
      }
    } catch {
      setError(view === "delete" ? "Couldn’t delete this bottle. Please retry." : "Couldn’t save. Check available storage and try again.");
    } finally {
      setBusy("");
    }
  }

  function save(input: FragranceInput) {
    return write(() => original ? updateFragrance(original.id, input) : createFragrance(input));
  }

  function checkpoint(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bottle) return;
    if (bottle.maturationNotes.length >= MAX_MATURATION_NOTES) {
      setError(`This bottle already has ${MAX_MATURATION_NOTES} checkpoints.`);
      return;
    }
    const note = maturationNoteInputSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!note.success) {
      setError("Choose a date and enter a note.");
      return;
    }
    void write(() => addMaturationNote(bottle.id, note.data));
  }

  return (
    <Sheet
      open={panel.open}
      onOpenChange={(open) => { if (!open && !busy) close(); }}
      title={titles[view]}
      footer={
        <>
          {error && <p role="alert" className="mb-3 text-sm">{error}</p>}
          <div key={view} className="flex gap-2">
            {gone ? <Button className="w-full" onClick={close}>Close</Button> : view === "details" ? (
              <>
                <Button variant="secondary" iconOnly aria-label="Delete bottle" onClick={() => go("delete")}>
                  <Trash2 size={18} aria-hidden />
                </Button>
                <Button className="grow" onClick={() => go("edit")}><Pencil aria-hidden size={17} /> Edit bottle</Button>
              </>
            ) : (
              <>
                {bottle && <Button variant="secondary" disabled={!!busy} onClick={() => go("details")}>Cancel</Button>}
                {view === "delete" && bottle ? (
                  <Button className="grow" disabled={!!busy} onClick={() => write(() => deleteFragrance(bottle.id))}>
                    {busy || "Delete bottle"}
                  </Button>
                ) : (
                  <Button className="grow" type="submit" form="bottle-form" disabled={!!busy}>
                    {busy || (view === "add" ? "Add bottle" : view === "edit" ? "Save changes" : "Save checkpoint")}
                  </Button>
                )}
              </>
            )}
          </div>
        </>
      }
    >
      <div key={view} tabIndex={-1} className="outline-none" ref={focusView}>
        {gone ? (
          <p role="status">This bottle is no longer in your wardrobe.</p>
        ) : view === "details" && bottle ? (
          <Details
            bottle={bottle}
            addNote={() => go("checkpoint")}
            removePhoto={(photo) => write(() => updateFragrance(bottle.id, { photos: (bottle.photos ?? []).filter((item) => item.id !== photo.id) }), true)}
            removeFile={(file) => write(() => updateFragrance(bottle.id, { files: (bottle.files ?? []).filter((item) => item.id !== file.id) }), true)}
          />
        ) : view === "delete" && bottle ? (
          <p className="wrap-anywhere">
            Permanently delete <strong>{bottle.brand} · {bottle.name}</strong>? This also deletes its
            maturation checkpoints, all linked wear logs and every layering combo that uses it. This can’t be undone.
          </p>
        ) : view === "checkpoint" && bottle ? (
          <form id="bottle-form" onSubmit={checkpoint} className="space-y-4 text-sm font-medium">
            <p className="text-secondary wrap-anywhere">{bottle.brand} · {bottle.name}</p>
            <label className="block">
              Date
              <input name="date" type="date" className={field} defaultValue={localDate()} required />
            </label>
            <label className="block">
              Maturation note
              <textarea name="text" className={`${field} py-3`} rows={5} maxLength={2000} placeholder="What changed since your last wear?" required />
            </label>
          </form>
        ) : (
          <fieldset className="min-w-0" disabled={!!busy}>
            <BottleEditor bottle={original} onSave={save} onError={setError} onCompress={(active) => setBusy(active ? "Preparing…" : "")} />
          </fieldset>
        )}
      </div>
    </Sheet>
  );
}
