/** Same-origin proxy for the public NCDR CAP feed.
 * The upstream response has no CORS header, and the app CSP only allows 'self'.
 * This handler fetches the official feed and CAP files, caches them briefly,
 * and does not log request URLs, counties, or client addresses.
 */
const FEED = "https://alerts.ncdr.nat.gov.tw/JSONAtomFeed.ashx";
const CAP_PREFIX = "https://alerts.ncdr.nat.gov.tw/Capstorage/";
const TTL_MS = 60_000;
const UA = "DaiOne-offline-prep/1.0 (public alert display; no user data)";

let cache = { at: 0, body: null };
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;
const rateHits = new Map();

export function allowAlertsRequest(key, now = Date.now()) {
  const fresh = (rateHits.get(key) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT) {
    rateHits.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateHits.set(key, fresh);
  return true;
}

function clientKey(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  const raw = (typeof forwarded === "string" ? forwarded.split(",")[0] : "") || req.socket?.remoteAddress || "local";
  return String(raw).trim() || "local";
}

function textOf(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  if (!match) return "";
  return match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").trim();
}

function areasOf(xml) {
  return [...xml.matchAll(/<areaDesc(?:\s[^>]*)?>([\s\S]*?)<\/areaDesc>/g)].map((match) => match[1].trim()).filter(Boolean);
}

function allowedCap(url) {
  return typeof url === "string" && url.startsWith(CAP_PREFIX) && !url.includes("..");
}

async function fetchText(url) {
  let last = new Error("upstream");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json, application/xml, text/xml" } });
      if (!res.ok) throw new Error("upstream");
      return await res.text();
    } catch (err) {
      last = err;
    }
  }
  throw last;
}

async function mapPool(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

async function buildPayload() {
  const feed = JSON.parse(await fetchText(FEED));
  const entries = Array.isArray(feed.entry) ? feed.entry : [];
  const now = Date.now();
  const current = entries.filter((entry) => {
    if (entry.status && entry.status !== "Actual") return false;
    if (entry.msgType === "Cancel") return false;
    const expires = Date.parse(String(entry.expires || "").replace(/\//g, "-"));
    // Feed expiry is a local display string. Keep the entry and let CAP expires decide.
    if (Number.isFinite(expires) && expires < now - 36 * 3600 * 1000) return false;
    return allowedCap(entry.link?.["@href"]);
  });
  const alerts = await mapPool(current, 6, async (entry) => {
    const capUrl = entry.link["@href"];
    try {
      const xml = await fetchText(capUrl);
      const status = textOf(xml, "status") || entry.status || "";
      const msgType = textOf(xml, "msgType") || entry.msgType || "";
      const expires = textOf(xml, "expires");
      if (status !== "Actual" || msgType === "Cancel") return null;
      if (expires && Date.parse(expires) <= Date.now()) return null;
      return {
        id: textOf(xml, "identifier") || entry.id,
        title: entry.title || textOf(xml, "event"),
        headline: textOf(xml, "headline"),
        description: textOf(xml, "description") || entry.summary?.["#text"] || "",
        sender: textOf(xml, "senderName") || entry.author?.name || "",
        sent: textOf(xml, "sent") || entry.updated || "",
        expires,
        status,
        msgType,
        areas: areasOf(xml),
        references: textOf(xml, "references"),
        web: textOf(xml, "web") || "",
        capUrl,
        platform: "https://alerts.ncdr.nat.gov.tw/web",
      };
    } catch {
      return null;
    }
  });
  return {
    source: "國家災害防救科技中心 民生示警公開資料平台",
    feed: FEED,
    rights: feed.rights || "Public Domain",
    feedUpdated: feed.updated || "",
    fetchedAt: new Date().toISOString(),
    alerts: dropSuperseded(alerts.filter(Boolean)),
  };
}

function dropSuperseded(alerts) {
  const replaced = new Set();
  for (const alert of alerts) {
    for (const token of String(alert.references || "").split(/[\s,]+/)) {
      if (token) replaced.add(token);
    }
  }
  return alerts.filter((alert) => !replaced.has(alert.id));
}

export async function alertsPayload() {
  if (cache.body && Date.now() - cache.at < TTL_MS) return cache.body;
  try {
    const body = await buildPayload();
    cache = { at: Date.now(), body };
    return body;
  } catch (err) {
    // A refresh failure keeps the last official payload. The first failure still surfaces.
    if (cache.body) return cache.body;
    throw err;
  }
}

export async function handleAlertsRequest(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end();
    return;
  }
  // Query strings never choose the upstream. The handler only fetches the fixed feed and CAP prefix.
  if (!allowAlertsRequest(clientKey(req))) {
    res.statusCode = 429;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Retry-After", "60");
    res.end(JSON.stringify({ error: "rate-limited" }));
    return;
  }
  try {
    const body = await alertsPayload();
    const json = JSON.stringify(body);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=30");
    if (req.method === "HEAD") res.end();
    else res.end(json);
  } catch {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "official-feed-unavailable" }));
  }
}

export function alertsMiddleware() {
  return (req, res, next) => {
    const path = (req.url || "").split("?")[0];
    if (path !== "/api/alerts") {
      next();
      return;
    }
    handleAlertsRequest(req, res);
  };
}
