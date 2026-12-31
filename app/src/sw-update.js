import { APP_VERSION, updateDecision } from "./version.js";

const ATTEMPT_KEY = "daione-update-attempt";
const RELOAD_KEY = "daione-sw-reloaded";
const UPDATE_MS = 60_000;

function showUpdateBanner() {
  if (typeof document === "undefined" || document.getElementById("daione-update-banner")) return;
  const bar = document.createElement("button");
  bar.id = "daione-update-banner";
  bar.type = "button";
  bar.setAttribute("role", "status");
  bar.textContent = "有新版本，點此更新";
  bar.style.cssText = [
    "position:sticky",
    "top:0",
    "z-index:80",
    "display:block",
    "width:100%",
    "margin:0",
    "padding:0.85rem 1rem",
    "border:0",
    "background:#8a3e08",
    "color:#fff",
    "font:inherit",
    "font-size:1.0625rem",
    "text-align:center",
    "cursor:pointer",
  ].join(";");
  bar.addEventListener("click", () => {
    location.reload();
  });
  document.body.prepend(bar);
}

async function readRemoteVersion() {
  const response = await fetch(`/version.json?t=${Date.now()}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return "";
  const body = await response.json();
  return typeof body?.version === "string" ? body.version : "";
}

async function activateWaiting(registration) {
  const waiting = registration.waiting;
  if (waiting) waiting.postMessage({ type: "SKIP_WAITING" });
  if (registration.installing) {
    registration.installing.addEventListener("statechange", () => {
      if (registration.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
    });
  }
}

async function forceUpdate(registration) {
  try {
    await registration.update();
  } catch {
    /* offline or blocked update check */
  }
  await activateWaiting(registration);
}

/**
 * Register the app shell worker and keep checking for a newer one.
 * Does not touch IndexedDB or the offline-prep-data cache.
 */
export function startServiceWorkerUpdates() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || refreshing) return;
    if (sessionStorage.getItem(RELOAD_KEY) === APP_VERSION) return;
    refreshing = true;
    sessionStorage.setItem(RELOAD_KEY, APP_VERSION);
    location.reload();
  });

  const boot = async () => {
    let registration;
    try {
      registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
    } catch {
      return;
    }

    const check = () => {
      forceUpdate(registration).catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    window.setInterval(check, UPDATE_MS);

    let remoteVersion = "";
    try {
      remoteVersion = await readRemoteVersion();
    } catch {
      return;
    }
    const decision = updateDecision({
      localVersion: APP_VERSION,
      remoteVersion,
      attemptedVersion: sessionStorage.getItem(ATTEMPT_KEY),
    });
    if (decision === "current") return;
    if (decision === "blocked") {
      showUpdateBanner();
      return;
    }
    sessionStorage.setItem(ATTEMPT_KEY, remoteVersion);
    await forceUpdate(registration);
    if (sessionStorage.getItem(RELOAD_KEY) === APP_VERSION && navigator.serviceWorker.controller) {
      showUpdateBanner();
      return;
    }
    sessionStorage.setItem(RELOAD_KEY, APP_VERSION);
    location.reload();
  };

  if (document.readyState === "complete") boot();
  else window.addEventListener("load", () => { boot(); });
}
