/** County filter for official NCDR alert records. Text stays as published. */

export const ALERT_FEED = "https://alerts.ncdr.nat.gov.tw/JSONAtomFeed.ashx";
export const ALERT_PLATFORM = "https://alerts.ncdr.nat.gov.tw/web";
export const ALERT_CACHE_KEY = "daione-alerts-cache";

export function normCounty(value) {
  return String(value || "").replaceAll("台", "臺");
}

export function alertMentionsCounty(alert, county) {
  const want = normCounty(county);
  if (!want) return false;
  const bare = want.replace(/[縣市]$/, "");
  const hay = normCounty([
    alert.description || "",
    alert.headline || "",
    alert.summary || "",
    ...(alert.areas || []),
  ].join("\n"));
  if (hay.includes(want)) return true;
  // CAP area names sometimes omit 縣/市, but a bare name alone is too easy to mismatch.
  return bare.length >= 2 && (alert.areas || []).some((area) => normCounty(area).startsWith(bare));
}

export function isCurrentAlert(alert, now = Date.now()) {
  if (!alert || alert.status !== "Actual") return false;
  if (alert.msgType === "Cancel") return false;
  if (!alert.expires) return true;
  const expires = Date.parse(alert.expires);
  return Number.isFinite(expires) ? expires > now : true;
}

export function countyAlerts(alerts, county, now = Date.now()) {
  return (alerts || []).filter((alert) => isCurrentAlert(alert, now) && alertMentionsCounty(alert, county));
}

const FLOOD_ALERT = /淹水|水災|豪雨|大雨|道路封閉|水庫放流|土石流|颱風|洪水/;

export function floodAlerts(alerts, county, now = Date.now()) {
  return countyAlerts(alerts, county, now).filter((alert) => FLOOD_ALERT.test([
    alert.title || "",
    alert.headline || "",
    alert.summary || "",
    alert.description || "",
  ].join("\n")));
}

export function readAlertCache(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(ALERT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.fetchedAt || !Array.isArray(parsed.alerts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeAlertCache(payload, storage = globalThis.localStorage) {
  storage?.setItem(ALERT_CACHE_KEY, JSON.stringify(payload));
}
