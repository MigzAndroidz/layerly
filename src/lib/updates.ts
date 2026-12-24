export type UpdateStatus =
  | "unsupported" | "checking" | "current" | "offline" | "error" | "unavailable"
  | "ready" | "applying" | "retry" | "reload";

// One per loaded document, not shared storage: another window can activate a
// worker for everyone, but it must never give consent to reload this window.
export function watchUpdates(show: (status: UpdateStatus) => void) {
  if (!navigator.serviceWorker) {
    show("unsupported");
    return null;
  }
  const workers = navigator.serviceWorker;
  const listeners = new AbortController();
  const { signal } = listeners;
  let registration: ServiceWorkerRegistration | undefined;
  let controller = workers.controller;
  let installing: ServiceWorker | null = null;
  let consent: ServiceWorker | null = null;
  let timer: ReturnType<typeof setTimeout>;
  let checking = false;
  let needsReload = false;
  let reloading = false;

  function status(next: UpdateStatus) {
    if (signal.aborted || reloading) return;
    if (needsReload) show("reload");
    else if (consent) show("applying");
    else if (registration?.waiting && registration.active) show(next === "retry" ? "retry" : "ready");
    else show(next);
  }

  function failed() {
    status(!navigator.onLine ? "offline" : registration?.active ? "error" : "unavailable");
  }

  function watchInstall() {
    const worker = registration?.installing;
    if (!worker || worker === installing) return;
    installing = worker;
    status("checking");
    function changed() {
      if (!worker || worker !== installing) return;
      if (worker.state === "installed" && registration?.active) status("ready");
      else if (worker.state === "activated") status(navigator.onLine ? "current" : "offline");
      else if (worker.state === "redundant") {
        failed();
        if (!registration?.active) registration = undefined;
      } else return;
      worker.removeEventListener("statechange", changed);
      installing = null;
    }
    worker.addEventListener("statechange", changed, { signal });
  }

  async function check() {
    if (checking || consent || needsReload || signal.aborted) return;
    checking = true;
    try {
      if (!registration) {
        registration = await workers.register("/sw.js");
        if (signal.aborted) return;
        registration.addEventListener("updatefound", watchInstall, { signal });
        watchInstall();
      }
      if (registration.waiting && registration.active) return status("ready");
      if (!navigator.onLine) return status("offline");
      if (registration.installing) return status("checking");
      status("checking");
      await registration.update();
      // update() can resolve before Workbox finishes precaching the release.
      if (registration.installing) return;
      if (!registration.active) return failed();
      status(navigator.onLine ? "current" : "offline");
    } catch {
      failed();
      if (!registration?.active) registration = undefined;
    } finally {
      checking = false;
    }
  }

  function canReload() {
    // Editors are modal sheets. Recheck at controllerchange in case the user
    // started a new edit or backup after tapping Update.
    return !document.querySelector("[data-welcome], .sheet, [aria-busy=true]");
  }

  function reload() {
    if (reloading || !canReload()) return;
    reloading = true;
    window.location.reload();
  }

  function apply() {
    if (consent || signal.aborted || !canReload()) return;
    if (needsReload) return reload();
    const waiting = registration?.waiting;
    if (!waiting) return void check();
    consent = waiting;
    status("applying");
    function retry() {
      consent = null;
      status(registration?.waiting ? "retry" : "error");
    }
    try {
      waiting.postMessage({ type: "SKIP_WAITING" });
      timer = setTimeout(retry, 15_000);
    } catch {
      retry();
    }
  }

  workers.addEventListener("controllerchange", () => {
    const next = workers.controller;
    if (!next || next === controller) return;
    const accepted = next === consent;
    // clientsClaim also fires on a first install, which is not an upgrade.
    needsReload = !!controller || accepted;
    controller = next;
    consent = null;
    clearTimeout(timer);
    if (accepted) reload();
    if (needsReload) status("reload");
  }, { signal });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check();
  }, { signal });
  window.addEventListener("pageshow", (event) => { if (event.persisted) void check(); }, { signal });
  window.addEventListener("online", check, { signal });
  window.addEventListener("offline", () => status("offline"), { signal });
  void check();

  return {
    check,
    apply,
    dispose() {
      listeners.abort();
      clearTimeout(timer);
    },
  };
}
