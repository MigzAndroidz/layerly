"use client";

import { ArrowDownCircle, RefreshCw } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { watchUpdates, type UpdateStatus } from "@/lib/updates";
import { Button } from "./ui";

const messages: Record<UpdateStatus, string> = {
  unsupported: "Updates aren’t available in this browser.",
  checking: "Checking…",
  current: "Layerly is up to date.",
  offline: "You’re offline. Connect to check again.",
  error: "Couldn’t check for updates. Try again.",
  unavailable: "Couldn’t prepare offline access. Try again.",
  ready: "Update ready",
  applying: "Updating…",
  retry: "Couldn’t apply the update. Try again.",
  reload: "Reload to finish updating.",
};

const Updates = createContext<{ status: UpdateStatus; check: () => void }>({
  status: "checking", check: () => {},
});

export function CheckForUpdates() {
  const { status, check } = useContext(Updates);
  return (
    <button
      type="button"
      className="flex min-h-13 w-full items-center justify-between gap-3 py-3 text-left"
      disabled={status === "unsupported" || status === "checking" || status === "applying"}
      aria-label="Check for updates"
      aria-describedby="update-status"
      onClick={check}
    >
      <span>
        Check for updates
        <span id="update-status" role="status" className="mt-0.5 block text-sm text-secondary">{messages[status]}</span>
      </span>
      <RefreshCw size={18} aria-hidden className={status === "checking" ? "motion-safe:animate-spin" : "text-secondary"} />
    </button>
  );
}

export function AppUpdates({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateStatus>(process.env.NODE_ENV === "production" ? "checking" : "unsupported");
  const [later, setLater] = useState(false);
  const updates = useRef<ReturnType<typeof watchUpdates>>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const watcher = watchUpdates(setStatus);
    updates.current = watcher;
    return () => watcher?.dispose();
  }, []);

  function check() {
    setLater(false);
    void updates.current?.check();
  }

  const applying = status === "applying";
  const prompt = status === "ready" || status === "reload" || status === "retry" || applying;
  return (
    <Updates value={{ status, check }}>
      {status === "unavailable" && <p role="alert" className="notice">{messages.unavailable}</p>}
      {children}
      {prompt && !later && (
        <aside
          aria-labelledby="update-title"
          className="update-prompt sticky z-30 mx-auto mt-5 rounded-3xl border border-hairline bg-sheet p-4 shadow-xl"
        >
          <div role="status" className="mb-4 flex gap-3">
            <ArrowDownCircle className="mt-0.5 shrink-0" size={24} aria-hidden />
            <div>
              <h2 id="update-title" className="text-lg font-semibold tracking-tight">
                {status === "reload" ? "Reload to finish updating" : "Update ready"}
              </h2>
              <p className="mt-0.5 text-sm text-secondary">
                {status === "retry" ? messages.retry : "Save your edits before reloading Layerly."}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={applying} onClick={() => setLater(true)}>Later</Button>
            <Button className="grow px-3" disabled={applying} onClick={() => updates.current?.apply()}>
              {applying ? messages.applying : status === "reload" ? "Reload" : "Update & reload"}
            </Button>
          </div>
        </aside>
      )}
    </Updates>
  );
}
