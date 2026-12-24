"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronRight, Download, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ZodError } from "zod";
import { About } from "@/components/about";
import { AppearanceControls } from "@/components/appearance-controls";
import { ProfileCard } from "@/components/profile";
import { Button, Page, Sheet, Skeleton } from "@/components/ui";
import { downloadBackup, importBackup, resetData } from "@/lib/backup";
import { db } from "@/lib/db";
import { canRequestPersistence, requestStoragePersistence, storageStatus } from "@/lib/storage";

function size(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${Number(bytes.toFixed(1))} ${units[i]}`;
}

function useDeviceStorage(counts?: string) {
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof storageStatus>>>();
  const [request, setRequest] = useState<"pending" | "granted" | "denied">();
  useEffect(() => {
    if (!counts) return;
    let active = true;
    function refresh() {
      storageStatus().then((status) => {
        if (active) setStorage(status);
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [counts]);

  async function requestPersistence() {
    if (request === "pending" || !canRequestPersistence()) return;
    setRequest("pending");
    setRequest(await requestStoragePersistence() ? "granted" : "denied");
  }

  return { storage, request, requestPersistence };
}

function StorageCard({ counts, storage, request, requestPersistence }: { counts?: string } & ReturnType<typeof useDeviceStorage>) {
  const granted = request === "granted" || storage?.persisted;
  const supported = canRequestPersistence();
  const pending = request === "pending";
  const status = pending ? "Requesting…" : granted ? "Granted" : !supported ? "Unsupported"
    : request === "denied" ? "Not granted" : "Best effort";

  return (
    <section aria-labelledby="storage" className="surface rounded-3xl p-5">
      <h2 id="storage" className="text-xl font-semibold tracking-tight">On this device</h2>
      <p className="mt-1 text-sm text-secondary">{counts ?? "Counting records…"}</p>
      {storage ? (
        <>
          <p className="mt-4 flex justify-between gap-2 border-b border-hairline py-3 text-sm">
            Estimated site usage
            <span className="text-right font-semibold">
              {storage.usage === undefined ? "Unavailable" : size(storage.usage)}
              {storage.usage !== undefined && !!storage.quota && ` of ${size(storage.quota)}`}
            </span>
          </p>
          <button
            type="button"
            aria-disabled={pending || granted || !supported}
            aria-describedby="persistence-help"
            className="mb-2 flex min-h-12 w-full items-center justify-between gap-2 text-left text-sm aria-disabled:cursor-default"
            onClick={() => { if (!granted) void requestPersistence(); }}
          >
            Storage persistence
            <span className="flex items-center gap-1 font-semibold" aria-live="polite">
              {status}
              {!pending && (granted ? <Check size={16} aria-hidden /> : supported && <ChevronRight size={16} aria-hidden />)}
            </span>
          </button>
          <p id="persistence-help" className="text-sm text-secondary">
            {granted ? "Clearing site data still removes your wardrobe."
              : !supported ? "This browser can’t request persistent storage."
              : request === "denied" ? "Your browser may clear data when space is low. Tap to retry."
              : "Request persistence to help protect your wardrobe when space is low."} Export a backup regularly.
          </p>
        </>
      ) : <Skeleton className="mt-5 h-28 bg-pill" />}
    </section>
  );
}

function summary(bottles: number, wears: number, combos: number) {
  return [
    `${bottles} bottle${bottles === 1 ? "" : "s"}`,
    `${wears} wear${wears === 1 ? "" : "s"}`,
    `${combos} combo${combos === 1 ? "" : "s"}`,
  ].join(" · ");
}

type Action = "export" | "import" | "reset";

function failure(action: Action, error: unknown) {
  if (action === "export") return "Couldn’t export your backup. Try again.";
  if (action === "reset") return "Couldn’t reset data. Your records were kept.";
  if (error instanceof SyntaxError) return "Invalid JSON. Choose a Layerly backup file.";
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    if (issue.code === "custom") return issue.message;
    if (issue.path[0] === "version") return "Unsupported backup version. Choose a Layerly v1 backup.";
    return "Invalid backup. Choose an unmodified Layerly JSON file.";
  }
  if (error instanceof Error && error.name === "QuotaExceededError") return "Not enough space. Free up storage and retry.";
  return "Couldn’t read this backup. Check the file and its photos and attachments. No records were added.";
}

export default function SettingsPage() {
  const counts = useLiveQuery(async () => summary(...await Promise.all([
    db.fragrances.count(), db.wear_logs.count(), db.layering_combos.count(),
  ])), []);
  const picker = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<Action>();
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const device = useDeviceStorage(counts);

  async function run(action: Action, task: () => Promise<string>) {
    if (busy) return;
    setBusy(action);
    setNotice(undefined);
    try {
      setNotice({ message: await task() });
    } catch (error) {
      setNotice({ message: failure(action, error), error: true });
    } finally {
      setBusy(undefined);
      setConfirm(false);
    }
  }

  return (
    <Page title="Settings">
      <div className="grid gap-4">
        <ProfileCard />
        <AppearanceControls />
        <div className="grid gap-4 md:grid-cols-2">
          <StorageCard counts={counts} {...device} />
          <section aria-labelledby="backup" aria-busy={!!busy} className="surface rounded-3xl p-5">
            <h2 id="backup" className="text-xl font-semibold tracking-tight">Backup &amp; restore</h2>
            <p className="mt-1 text-sm text-secondary">
              Save bottles, photos, files, wears, combos and your display name in one JSON file. Merging adds missing records and keeps local edits, including a name you cleared.
            </p>
            <div className="mt-5 grid gap-2">
              <Button disabled={!!busy} onClick={() => run("export", async () => {
                // Browser permission prompts must never delay a download.
                void device.requestPersistence();
                await downloadBackup();
                return "Backup prepared. Check your downloads.";
              })}>
                <Download aria-hidden size={18} /> {busy === "export" ? "Exporting…" : "Export Backup"}
              </Button>
              <input
                ref={picker}
                hidden
                type="file"
                accept=".json,application/json"
                aria-label="Layerly backup file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void run("import", async () => {
                    const result = await importBackup(await file.text());
                    const profile = result.profile === "restored" ? " Display name restored."
                      : result.profile === "blocked" ? " Couldn’t save your display name. Check site storage." : "";
                    return `Added ${result.added} (${summary(result.fragrances, result.wearLogs, result.layeringCombos)}). Skipped ${result.skipped} existing.${profile}`;
                  });
                }}
              />
              <Button variant="secondary" disabled={!!busy} onClick={() => picker.current?.click()}>
                <Upload aria-hidden size={18} /> {busy === "import" ? "Merging…" : "Import / Merge"}
              </Button>
              {notice && <p role={notice.error ? "alert" : "status"} className="py-2 text-center text-sm">{notice.message}</p>}
              <Button variant="ghost" disabled={!!busy} onClick={() => setConfirm(true)}>
                <Trash2 aria-hidden size={17} /> Reset Data
              </Button>
            </div>
          </section>
        </div>
        <About />
      </div>
      <Sheet
        open={confirm}
        onOpenChange={(open) => { if (!busy) setConfirm(open); }}
        title="Reset all data?"
        description="This permanently deletes all bottles, photos, files, maturation notes, wear logs, saved combos and your display name on this device. Your appearance settings stay."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" disabled={!!busy} onClick={() => setConfirm(false)}>Cancel</Button>
            <Button className="grow" disabled={!!busy} onClick={() => run("reset", async () => {
              const { profileReset } = await resetData();
              return profileReset ? "Wardrobe and display name deleted." : "Wardrobe deleted. Couldn’t clear your display name. Check site storage.";
            })}>
              {busy === "reset" ? "Deleting…" : "Delete all data"}
            </Button>
          </div>
        }
      >
        <p className="mb-2 font-semibold">{counts}</p>
        <p className="text-sm">This can’t be undone. Export a backup first if you want to restore your data later.</p>
      </Sheet>
    </Page>
  );
}
