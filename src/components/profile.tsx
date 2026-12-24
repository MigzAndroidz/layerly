"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  displayNameSchema, greeting, nameKey, nameLimit, readDisplayName, saveDisplayName, welcomeKey,
} from "@/lib/profile";
import { BrandMark, Button, Sheet } from "./ui";

function subscribe(update: () => void) {
  window.addEventListener(nameKey, update);
  window.addEventListener(welcomeKey, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(nameKey, update);
    window.removeEventListener(welcomeKey, update);
    window.removeEventListener("storage", update);
  };
}

function useDisplayName() {
  return useSyncExternalStore(subscribe, readDisplayName, () => undefined);
}

export function Greeting() {
  const name = useDisplayName();
  const [hour, setHour] = useState<number>();
  useEffect(() => {
    function refresh() { setHour(new Date().getHours()); }
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return hour === undefined || name === undefined ? "Your shelf, layered." : greeting(hour, name);
}

function NameForm({ initial = "", welcome, done }: { initial?: string; welcome?: boolean; done: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  function save(input: string) {
    const parsed = displayNameSchema.safeParse(input);
    if (!parsed.success) return setError(`Use up to ${nameLimit} characters on one line.`);
    if (!saveDisplayName(parsed.data)) return setError("Can’t save your name. Allow site storage and try again.");
    done();
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); save(value); }}>
      <label className="grid gap-2 text-sm font-medium">
        Display name (optional)
        <input
          className="surface h-13 w-full rounded-2xl px-4 font-normal placeholder:text-secondary"
          placeholder="Your name"
          autoComplete="off"
          maxLength={nameLimit}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
      <div className="mt-6 grid gap-2">
        <Button type="submit" disabled={welcome && !value.trim()}>{welcome ? "Continue" : "Save"}</Button>
        {welcome ? <Button variant="ghost" onClick={done}>Skip</Button> : initial && (
          <Button variant="ghost" onClick={() => save("")}>Clear name</Button>
        )}
      </div>
    </form>
  );
}

export function Welcome() {
  const visible = useSyncExternalStore(subscribe, () => !!document.documentElement.dataset.welcome, () => true);
  function finish() {
    try {
      localStorage.setItem(welcomeKey, "true");
    } catch {
      // Skip must work even when storage is blocked.
    }
    delete document.documentElement.dataset.welcome;
    window.dispatchEvent(new Event(welcomeKey));
    document.getElementById("content")?.focus({ preventScroll: true });
  }
  if (!visible) return null;
  return (
    <div className="welcome">
      <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-7 pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))]">
        <BrandMark className="mb-6 h-20 w-16 shrink-0" />
        <h1 className="text-[2rem] leading-tight font-bold tracking-tight">Welcome to Layerly</h1>
        <p className="mt-3 mb-8 text-secondary">Add a name for your daily greeting. It stays on this device unless you export a backup. No account needed.</p>
        <NameForm welcome done={finish} />
      </main>
    </div>
  );
}

export function ProfileCard() {
  const name = useDisplayName();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="profile" className="surface rounded-3xl p-5">
      <h2 id="profile" className="text-xl font-semibold tracking-tight">Profile</h2>
      <button
        className="flex min-h-13 w-full items-center gap-2 text-left"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="shrink-0">Display name</span>
        <span className="ml-auto truncate text-secondary">{name === undefined ? "" : name || "Not set"}</span>
        <ChevronRight size={17} aria-hidden className="shrink-0 text-secondary" />
      </button>
      <p className="text-sm text-secondary">Only used for your greeting. No account needed.</p>
      <Sheet open={open} onOpenChange={setOpen} title="Display name" description="Saved on this device and included in your backups.">
        {open && <NameForm initial={name ?? ""} done={() => setOpen(false)} />}
      </Sheet>
    </section>
  );
}
