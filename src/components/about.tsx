"use client";

import { ChevronRight, CloudDownload, FileText, RefreshCw, ShieldCheck, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import type { UpdateStatus } from "@/lib/updates";
import { useAppUpdates } from "./app-updates";
import { BrandMark, Sheet } from "./ui";

const documents = [
  {
    title: "Privacy Policy",
    icon: ShieldCheck,
    summary: "How Layerly keeps your data on this device.",
    sections: [
      ["What stays here", "This browser stores your bottles, photos, files, notes, wear logs and saved combos in IndexedDB. Your optional display name and preferences live in localStorage. Layerly has no account, app backend, tracking or automatic cloud uploads."],
      ["When you’re online", "Your browser requests static files to load Layerly and check for updates. The host may log normal request details like your IP address and browser type. Layerly doesn’t send your wardrobe, photos, files or display name with those requests."],
      ["Backups you control", "Export Backup creates a plain JSON file that includes your photos, files, notes and display name. You choose where to save or share it. Anyone with the file can read it. Import runs on your device."],
      ["Deleting your data", "Reset Data removes your wardrobe, photos, files and name. Clearing site data also removes your preferences. Neither deletes copies you’ve exported."],
    ],
  },
  {
    title: "Terms of Use",
    icon: FileText,
    summary: "Guidelines for using Layerly and its suggestions.",
    sections: [
      ["Using Layerly", "Use Layerly to organize your fragrances and record wears. Only add photos, files and other content you have permission to use."],
      ["Fragrance suggestions", "Pairings, spray counts and fill estimates are guides, not guarantees or medical advice. Follow the product instructions and avoid ingredients you’re sensitive to."],
      ["Keeping your records", "Layerly is provided as is. Browser storage can be cleared or lost, and switching devices, browsers or sites won’t transfer your data. There’s no server copy to recover. Export backups regularly and keep them private."],
    ],
  },
];

function AboutAction({ title, icon: Icon, summary, onClick, updateStatus }: {
  title: string;
  icon: LucideIcon;
  summary: string;
  onClick: () => void;
  updateStatus?: UpdateStatus;
}) {
  const id = useId();
  const detail = updateStatus ? "update-status" : id;
  return (
    <button
      type="button"
      className="flex w-full items-start gap-3 rounded-[1.15rem] border border-hairline bg-canvas p-4 text-left transition-colors enabled:active:bg-pill disabled:opacity-100"
      aria-label={title}
      aria-describedby={detail}
      aria-haspopup={updateStatus ? undefined : "dialog"}
      disabled={updateStatus === "unsupported" || updateStatus === "checking" || updateStatus === "applying"}
      onClick={onClick}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-pill">
        <Icon size={19} aria-hidden />
      </span>
      <span className="min-w-0 grow">
        <span className="block font-bold tracking-tight">{title}</span>
        <span id={detail} role={updateStatus ? "status" : undefined} className="mt-0.5 block text-sm whitespace-pre-line text-secondary">
          {summary}
        </span>
      </span>
      <span className="shrink-0 self-center text-secondary">
        {updateStatus
          ? <RefreshCw size={18} aria-hidden className={updateStatus === "checking" ? "motion-safe:animate-spin" : undefined} />
          : <ChevronRight size={18} aria-hidden />}
      </span>
    </button>
  );
}

export function About() {
  const [selected, setSelected] = useState(documents[0]);
  const [open, setOpen] = useState(false);
  const { status, check, message } = useAppUpdates();
  return (
    <section aria-labelledby="about">
      <h2 id="about" className="mt-1 mb-2 px-2 text-xs font-semibold tracking-widest text-secondary uppercase">About</h2>
      <div className="surface p-4">
        <div className="flex items-center gap-3 px-2 pt-1 pb-5">
          <BrandMark className="h-auto w-10 shrink-0" />
          <div className="min-w-0 text-sm text-secondary">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold tracking-tight text-primary">Layerly</h3>
              <span className="rounded-md bg-pill px-2 py-0.5 text-xs font-medium">v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
            </div>
            <p className="mt-1 text-pretty">Your offline fragrance wardrobe and wear log.</p>
            <p className="mt-2">Made by <span className="font-semibold text-primary">Miguel Lawrence</span></p>
          </div>
        </div>
        <div className="grid gap-4">
          <AboutAction
            title="Check for updates"
            icon={CloudDownload}
            summary={message}
            onClick={check}
            updateStatus={status}
          />
          {documents.map((doc) => (
            <AboutAction
              key={doc.title}
              title={doc.title}
              icon={doc.icon}
              summary={doc.summary}
              onClick={() => { setSelected(doc); setOpen(true); }}
            />
          ))}
        </div>
      </div>
      <Sheet open={open} title={selected.title} onOpenChange={setOpen}>
        <div className="space-y-5">
          {selected.sections.map(([heading, text]) => (
            <section key={heading}>
              <h3 className="mb-1 font-semibold">{heading}</h3>
              <p className="text-[.9375rem] leading-relaxed text-secondary">{text}</p>
            </section>
          ))}
        </div>
      </Sheet>
    </section>
  );
}
