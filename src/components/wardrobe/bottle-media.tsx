import { Download, FileText, ImagePlus, Paperclip, Star, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { compressPhoto } from "@/lib/photo-compressor";
import { downloadBlob, formatBytes, readAttachment } from "@/lib/media";
import {
  MAX_FILES,
  MAX_PHOTOS,
  photoCount,
  type BottleFile,
  type BottlePhoto,
  type Concentration,
} from "@/lib/schemas";
import { BottleImage } from "./artwork";

function LocalImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const showPhoto = useCallback((node: HTMLImageElement | null) => {
    if (!node) return;
    const url = URL.createObjectURL(blob);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // Local object URLs require no Next.js optimization or network requests.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={showPhoto} alt={alt} className={`fragrance-photo object-cover ${className ?? ""}`} />;
}

export function PhotoViewer({ blob, onClose }: { blob: Blob; onClose: () => void }) {
  return (
    <div className="mb-4">
      <div className="overflow-hidden rounded-2xl bg-pill">
        <LocalImage blob={blob} alt="Bottle photo" className="max-h-80 w-full" />
      </div>
      <Button variant="secondary" className="mt-2 w-full text-sm" onClick={onClose}>Close photo</Button>
    </div>
  );
}

type MediaState = {
  photo?: Blob;
  photos: BottlePhoto[];
  files: BottleFile[];
};

export function BottleMediaEditor({
  concentration,
  media,
  change,
  onBusy,
  onError,
}: {
  concentration: Concentration;
  media: MediaState;
  change: (next: MediaState) => void;
  onBusy: (busy: boolean) => void;
  onError: (error: string) => void;
}) {
  const photosInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState<Blob>();
  const room = MAX_PHOTOS - photoCount(media.photo, media.photos);

  async function addPhotos(list: File[]) {
    if (!list.length) return;
    if (room <= 0) return onError(`Use up to ${MAX_PHOTOS} photos per bottle.`);
    const accepted = list.slice(0, room);
    onBusy(true);
    onError("");
    const next = [...media.photos];
    let cover = media.photo;
    let failed = "";
    for (const file of accepted) {
      try {
        const blob = await compressPhoto(file);
        if (!cover) cover = blob;
        else next.push({ id: crypto.randomUUID(), blob });
      } catch (error) {
        failed = error instanceof Error ? error.message : "Couldn’t load this photo.";
      }
    }
    change({ ...media, photo: cover, photos: next });
    if (list.length > accepted.length) onError(`Only ${room} more ${room === 1 ? "photo" : "photos"} can be added.`);
    else if (failed) onError(failed);
    onBusy(false);
  }

  async function addFiles(list: File[]) {
    if (!list.length) return;
    const open = MAX_FILES - media.files.length;
    if (open <= 0) return onError(`Use up to ${MAX_FILES} files per bottle.`);
    onBusy(true);
    onError("");
    const next = [...media.files];
    let failed = "";
    for (const file of list.slice(0, open)) {
      try {
        next.push(await readAttachment(file));
      } catch (error) {
        failed = error instanceof Error ? error.message : "Couldn’t add this file.";
      }
    }
    change({ ...media, files: next });
    if (list.length > open) onError(`Only ${open} more ${open === 1 ? "file" : "files"} can be added.`);
    else if (failed) onError(failed);
    onBusy(false);
  }

  function makeCover(photo: BottlePhoto) {
    const extras = media.photos.filter((item) => item !== photo);
    if (media.photo) extras.unshift({ id: crypto.randomUUID(), blob: media.photo });
    change({ ...media, photo: photo.blob, photos: extras });
  }

  function removeCover() {
    const [next, ...rest] = media.photos;
    change({ ...media, photo: next?.blob, photos: rest });
  }

  return (
    <div className="space-y-4">
      {viewing && <PhotoViewer blob={viewing} onClose={() => setViewing(undefined)} />}
      <div className="flex items-center gap-4">
        <button type="button" className="size-24 shrink-0 overflow-hidden rounded-2xl bg-pill" aria-label="View cover photo" disabled={!media.photo} onClick={() => media.photo && setViewing(media.photo)}>
          <BottleImage bottle={{ photo: media.photo, concentration }} />
        </button>
        <div>
          <input ref={photosInput} hidden type="file" accept="image/*" multiple aria-label="Add photos" onChange={(event) => {
            const files = [...event.target.files ?? []];
            event.target.value = "";
            void addPhotos(files);
          }} />
          <Button variant="secondary" className="px-4 text-sm" disabled={room <= 0} onClick={() => photosInput.current?.click()}>
            <ImagePlus size={17} aria-hidden /> {media.photo ? "Add photos" : "Add photo"}
          </Button>
          {media.photo ? (
            <Button variant="ghost" className="flex px-2 text-sm text-secondary" onClick={removeCover}>
              <X size={15} aria-hidden /> Remove cover
            </Button>
          ) : (
            <p className="mt-2 text-xs font-normal text-secondary">Optional · Up to {MAX_PHOTOS} photos · Stored on this device</p>
          )}
        </div>
      </div>
      {media.photos.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-normal text-secondary">More photos · {photoCount(media.photo, media.photos)} / {MAX_PHOTOS}</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {media.photos.map((photo) => (
              <div key={photo.id} className="w-16 shrink-0">
                <button type="button" className="block size-16 overflow-hidden rounded-xl bg-pill" aria-label="View photo" onClick={() => setViewing(photo.blob)}>
                  <LocalImage blob={photo.blob} alt="" className="size-full" />
                </button>
                <Button variant="ghost" className="mt-1 h-9 w-full px-0 text-[.65rem]" onClick={() => makeCover(photo)}>
                  <Star size={12} aria-hidden /> Cover
                </Button>
                <Button variant="ghost" className="h-8 w-full px-0 text-[.65rem] text-secondary" onClick={() => change({ ...media, photos: media.photos.filter((item) => item !== photo) })}>
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-lg font-semibold tracking-tight">Files</h3>
          <span className="text-xs font-normal text-secondary">{media.files.length} / {MAX_FILES}</span>
        </div>
        {media.files.length === 0 && <p className="mb-2 text-xs font-normal text-secondary">PDF, text, CSV or JSON. Up to 2 MB each.</p>}
        <ul className="divide-y divide-hairline">
          {media.files.map((file) => (
            <li key={file.id} className="flex items-center gap-2 py-2">
              <FileText size={16} aria-hidden className="shrink-0 text-secondary" />
              <span className="min-w-0 grow">
                <span className="block truncate">{file.name}</span>
                <span className="text-xs font-normal text-secondary">{formatBytes(file.blob.size)}</span>
              </span>
              <Button variant="ghost" iconOnly aria-label={`Download ${file.name}`} onClick={() => downloadBlob(file.blob, file.name)}>
                <Download size={16} aria-hidden />
              </Button>
              <Button variant="ghost" iconOnly aria-label={`Remove ${file.name}`} onClick={() => change({ ...media, files: media.files.filter((item) => item !== file) })}>
                <X size={16} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <input ref={filesInput} hidden type="file" multiple aria-label="Add files" accept=".pdf,.txt,.csv,.json,.md,application/pdf,text/plain,text/csv,application/json,text/markdown" onChange={(event) => {
          const files = [...event.target.files ?? []];
          event.target.value = "";
          void addFiles(files);
        }} />
        <Button variant="secondary" className="mt-2 w-full text-sm" disabled={media.files.length >= MAX_FILES} onClick={() => filesInput.current?.click()}>
          <Paperclip size={16} aria-hidden /> Add file
        </Button>
      </div>
    </div>
  );
}

export function BottleMediaDetails({
  photo,
  photos,
  files,
  onRemovePhoto,
  onRemoveFile,
}: {
  photo?: Blob;
  photos: BottlePhoto[];
  files: BottleFile[];
  onRemovePhoto: (photo: BottlePhoto) => void;
  onRemoveFile: (file: BottleFile) => void;
}) {
  const [viewing, setViewing] = useState<Blob>();
  const gallery = [
    ...(photo ? [{ id: "cover", blob: photo, cover: true }] : []),
    ...photos.map((item) => ({ ...item, cover: false })),
  ];
  if (!gallery.length && !files.length) return null;
  return (
    <div className="mt-5 border-t border-hairline pt-5">
      {viewing && <PhotoViewer blob={viewing} onClose={() => setViewing(undefined)} />}
      {gallery.length > 0 && (
        <>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-lg font-semibold tracking-tight">Photos</h3>
            <span className="text-sm text-secondary">{gallery.length} / {MAX_PHOTOS}</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {gallery.map((item) => (
              <div key={item.id} className="w-20 shrink-0">
                <button type="button" className="block size-20 overflow-hidden rounded-xl bg-pill" aria-label={item.cover ? "View cover photo" : "View photo"} onClick={() => setViewing(item.blob)}>
                  <LocalImage blob={item.blob} alt="" className="size-full" />
                </button>
                <p className="mt-1 truncate text-center text-[.65rem] text-secondary">{item.cover ? "Cover" : "Photo"}</p>
                {!item.cover && (
                  <Button variant="ghost" className="h-8 w-full px-0 text-[.65rem] text-secondary" onClick={() => onRemovePhoto(photos.find((photo) => photo.id === item.id)!)}>
                    Remove
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      {files.length > 0 && (
        <div className={gallery.length ? "mt-4" : ""}>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-lg font-semibold tracking-tight">Files</h3>
            <span className="text-sm text-secondary">{files.length} / {MAX_FILES}</span>
          </div>
          <ul className="divide-y divide-hairline">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-2 py-2">
                <FileText size={16} aria-hidden className="shrink-0 text-secondary" />
                <span className="min-w-0 grow">
                  <span className="block truncate">{file.name}</span>
                  <span className="text-xs text-secondary">{formatBytes(file.blob.size)}</span>
                </span>
                <Button variant="ghost" iconOnly aria-label={`Download ${file.name}`} onClick={() => downloadBlob(file.blob, file.name)}>
                  <Download size={16} aria-hidden />
                </Button>
                <Button variant="ghost" iconOnly aria-label={`Remove ${file.name}`} onClick={() => onRemoveFile(file)}>
                  <X size={16} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
