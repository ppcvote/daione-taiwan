import { nearest } from "./geo.js";
import { floodShelters } from "./flood.js";
import { tsunamiShelters } from "./tsunami.js";
import { walkMinutes } from "./walk.js";

function layerRecords(scenario, data, key) {
  const records = data?.[key + ".json"]?.records || [];
  if (key === "shelters" && scenario?.id === "typhoon") {
    const flood = floodShelters(records);
    if (flood.length) return flood;
  }
  if (key === "tsunami-shelters") {
    const own = data?.["tsunami-shelters.json"]?.records || [];
    if (own.length) return own;
    return tsunamiShelters(data?.["shelters.json"]?.records);
  }
  return records;
}

/** Nearest official points for a scenario. Each layer keeps its nearest point, even when another layer is closer. */
export function scenarioPlaces(scenario, data, here, limit = 4) {
  if (!here || !data || !scenario?.layers?.length) return [];
  const rows = [];
  for (const key of scenario.layers) {
    for (const item of nearest(layerRecords(scenario, data, key), here.lat, here.lon, limit)) {
      rows.push({ ...item, type: key });
    }
  }
  rows.sort((a, b) => a.meters - b.meters);
  const picked = [];
  const seen = new Set();
  for (const key of scenario.layers) {
    const hit = rows.find((item) => item.type === key && !seen.has(item.id));
    if (!hit) continue;
    picked.push(hit);
    seen.add(hit.id);
  }
  for (const item of rows) {
    if (picked.length >= limit) break;
    if (seen.has(item.id)) continue;
    picked.push(item);
    seen.add(item.id);
  }
  return picked.sort((a, b) => a.meters - b.meters);
}

export function beyondWalking(places) {
  return (places || []).some((item) => (walkMinutes(item.meters) || 0) > 15);
}
