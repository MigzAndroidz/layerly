"use client";

import { useState } from "react";
import { Button, EmptyState, Page, Sheet } from "@/components/ui";

export default function WardrobePage() {
  const [open, setOpen] = useState(false);
  return (
    <Page title="Wardrobe" subtitle="0 bottles">
      <EmptyState
        title="Your shelf, layered."
        description="Keep your fragrances, discover pairings and remember what you wore."
        action={<Button onClick={() => setOpen(true)}>How it works</Button>}
      />
      <Sheet title="Your private wardrobe" open={open} onOpenChange={setOpen}>
        <p className="text-secondary">
          Layerly keeps your collection in this browser. After the first visit you can open your
          shelf offline. Clearing site data removes your collection from this device.
        </p>
      </Sheet>
    </Page>
  );
}
