"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Sheet } from "./ui";

const documents = [
  {
    title: "Privacy Policy",
    sections: [
      ["What stays here", "This browser stores your bottles, photos, notes, wear logs and saved combos in IndexedDB. Your optional display name and preferences live in localStorage. Layerly has no account, app backend, tracking or automatic cloud uploads."],
      ["When you’re online", "Your browser requests static files to load Layerly and check for updates. The host may log normal request details like your IP address and browser type. Layerly doesn’t send your wardrobe or display name with those requests."],
      ["Backups you control", "Export Backup creates a plain JSON file that includes your photos, notes and display name. You choose where to save or share it. Anyone with the file can read it. Import runs on your device."],
      ["Deleting your data", "Reset Data removes your wardrobe and name. Clearing site data also removes your preferences. Neither deletes copies you’ve exported."],
    ],
  },
  {
    title: "Terms of Use",
    sections: [
      ["Using Layerly", "Use Layerly to organize your fragrances and record wears. Only add photos and other content you have permission to use."],
      ["Fragrance suggestions", "Pairings, spray counts and fill estimates are guides, not guarantees or medical advice. Follow the product instructions and avoid ingredients you’re sensitive to."],
      ["Keeping your records", "Layerly is provided as is. Browser storage can be cleared or lost, and switching devices, browsers or sites won’t transfer your data. There’s no server copy to recover. Export backups regularly and keep them private."],
    ],
  },
];

export function About() {
  const [selected, setSelected] = useState(documents[0]);
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="about" className="surface rounded-3xl px-5 pt-5 pb-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="about" className="text-xl font-semibold tracking-tight">About</h2>
        <span className="text-sm text-secondary">Layerly v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
      </div>
      {documents.map((doc) => (
        <button
          key={doc.title}
          className="flex min-h-13 w-full items-center justify-between gap-2 border-hairline text-left [&+button]:border-t"
          aria-haspopup="dialog"
          onClick={() => { setSelected(doc); setOpen(true); }}
        >
          {doc.title}
          <ChevronRight size={17} aria-hidden className="text-secondary" />
        </button>
      ))}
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
