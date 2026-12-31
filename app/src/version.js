/** Shell version shown in 更多. Bump this on every publish that must reach old installs. */
export const APP_VERSION = "2026.12.31-16";

export function versionParts(value) {
  return String(value || "")
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((part) => Number(part));
}

/** True when local is strictly older than remote. Equal or newer stays put. */
export function isOlderVersion(local, remote) {
  const left = versionParts(local);
  const right = versionParts(remote);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const a = left[i] || 0;
    const b = right[i] || 0;
    if (a < b) return true;
    if (a > b) return false;
  }
  return false;
}

/**
 * Decide whether a network version.json should force a service-worker update.
 * attemptedVersion is the remote version this tab already tried, so a failed
 * update cannot reload forever.
 */
export function updateDecision({ localVersion, remoteVersion, attemptedVersion }) {
  if (!remoteVersion || !isOlderVersion(localVersion, remoteVersion)) return "current";
  if (attemptedVersion === remoteVersion) return "blocked";
  return "update";
}
