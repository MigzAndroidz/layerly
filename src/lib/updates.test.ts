import { afterEach, expect, it, vi } from "vitest";
import { watchUpdates } from "./updates";

function setup() {
  const worker = Object.assign(new EventTarget(), { state: "installing", postMessage: vi.fn() });
  const registration = Object.assign(new EventTarget(), {
    active: {} as object | null,
    installing: null as typeof worker | null,
    waiting: null as typeof worker | null,
    update: vi.fn(async () => {}),
  });
  const serviceWorker = Object.assign(new EventTarget(), {
    register: vi.fn(async () => registration),
    controller: registration.active,
  });
  const browser = { serviceWorker, onLine: true };
  const page = Object.assign(new EventTarget(), { visibilityState: "visible", querySelector: vi.fn() });
  const reload = vi.fn();
  const show = vi.fn();
  vi.stubGlobal("navigator", browser);
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { reload } }));
  function activate() {
    registration.waiting = null;
    serviceWorker.controller = registration.active = worker;
    serviceWorker.dispatchEvent(new Event("controllerchange"));
  }
  return { browser, registration, serviceWorker, worker, show, page, reload, activate };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("recognizes an existing waiting worker even offline and reloads once after acceptance", async () => {
  const { browser, registration, worker, show, activate, reload } = setup();
  browser.onLine = false;
  registration.waiting = worker;
  const watcher = watchUpdates(show)!;
  await Promise.resolve();
  expect(show).toHaveBeenLastCalledWith("ready");
  expect(worker.postMessage).not.toHaveBeenCalled();
  watcher.apply();
  watcher.apply();
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({ type: "SKIP_WAITING" });
  expect(reload).not.toHaveBeenCalled();
  activate();
  activate();
  expect(reload).toHaveBeenCalledTimes(1);
});

it("doesn't mistake a first install and claim for an update", async () => {
  const { serviceWorker, registration, worker, show, activate, reload } = setup();
  registration.active = serviceWorker.controller = null;
  registration.installing = worker;
  watchUpdates(show);
  await Promise.resolve();
  registration.installing = null;
  worker.state = "installed";
  worker.dispatchEvent(new Event("statechange"));
  activate();
  worker.state = "activated";
  worker.dispatchEvent(new Event("statechange"));
  expect(show).not.toHaveBeenCalledWith("ready");
  expect(show).toHaveBeenLastCalledWith("current");
  expect(reload).not.toHaveBeenCalled();
});

it("waits for precaching and never reloads on another client's approval", async () => {
  const { registration, worker, show, activate, reload } = setup();
  registration.update.mockImplementation(async () => {
    registration.installing = worker;
    registration.dispatchEvent(new Event("updatefound"));
  });
  const watcher = watchUpdates(show)!;
  await Promise.resolve();
  await Promise.resolve();
  expect(show).toHaveBeenLastCalledWith("checking");
  registration.installing = null;
  registration.waiting = worker;
  worker.state = "installed";
  worker.dispatchEvent(new Event("statechange"));
  expect(show).toHaveBeenLastCalledWith("ready");
  activate();
  expect(show).toHaveBeenLastCalledWith("reload");
  expect(reload).not.toHaveBeenCalled();
  watcher.apply();
  expect(reload).toHaveBeenCalledTimes(1);
});

it("protects edits opened before acceptance or during activation", async () => {
  const { page, registration, worker, show, activate, reload } = setup();
  registration.waiting = worker;
  const watcher = watchUpdates(show)!;
  await Promise.resolve();
  page.querySelector.mockReturnValue(true);
  watcher.apply();
  expect(worker.postMessage).not.toHaveBeenCalled();
  page.querySelector.mockReturnValue(false);
  watcher.apply();
  page.querySelector.mockReturnValue(true);
  activate();
  expect(show).toHaveBeenLastCalledWith("reload");
  expect(reload).not.toHaveBeenCalled();
});

it("expires consent if activation stalls", async () => {
  vi.useFakeTimers();
  const { registration, worker, show, activate, reload } = setup();
  registration.waiting = worker;
  const watcher = watchUpdates(show)!;
  await Promise.resolve();
  watcher.apply();
  vi.advanceTimersByTime(15_000);
  expect(show).toHaveBeenLastCalledWith("retry");
  activate();
  expect(reload).not.toHaveBeenCalled();
});

it("checks on launch and foreground, and never reports current on failure or offline", async () => {
  const { registration, browser, page, show } = setup();
  const watcher = watchUpdates(show)!;
  await Promise.resolve();
  await Promise.resolve();
  expect(show).toHaveBeenLastCalledWith("current");
  registration.update.mockRejectedValueOnce(new Error("network failure"));
  page.dispatchEvent(new Event("visibilitychange"));
  await Promise.resolve();
  expect(show).toHaveBeenLastCalledWith("error");
  browser.onLine = false;
  await watcher.check();
  expect(show).toHaveBeenLastCalledWith("offline");
  watcher.dispose();
  browser.onLine = true;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(registration.update).toHaveBeenCalledTimes(2);
});
