import { bearing, bearingLabel, formatDistance, haversine } from "./geo.js";

export function relativeTurn(targetBearing, heading) {
  if (!Number.isFinite(targetBearing) || !Number.isFinite(heading)) return null;
  return ((targetBearing - heading) % 360 + 360) % 360;
}

export function headingFromOrientation(event) {
  if (!event) return null;
  if (Number.isFinite(event.webkitCompassHeading)) return event.webkitCompassHeading;
  if (event.absolute && Number.isFinite(event.alpha)) return (360 - event.alpha) % 360;
  return null;
}

export function needsOrientationPermission(api = globalThis.DeviceOrientationEvent) {
  return typeof api?.requestPermission === "function";
}

export function walkSentence(dirLabel, meters) {
  if (!dirLabel || !Number.isFinite(meters)) return "";
  return `往${dirLabel}方走 ${formatDistance(meters)}`;
}

export function guideFix(from, to) {
  if (!from || !to) return null;
  if (![from.lat, from.lon, to.lat, to.lon].every(Number.isFinite)) return null;
  const meters = haversine(from.lat, from.lon, to.lat, to.lon);
  const dir = bearing(from.lat, from.lon, to.lat, to.lon);
  const dirLabel = bearingLabel(dir);
  return { meters, dir, dirLabel, sentence: walkSentence(dirLabel, meters) };
}

export const STRAIGHT_LINE_WARNING =
  "這是直線方向，不是沿路導航。請走道路，並聽從現場人員與標示。";
