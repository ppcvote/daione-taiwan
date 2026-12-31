const FORMAT = "offline-prep-pack";

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function sha256Text(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function wrapPack(kind, payload, extra = {}) {
  const body = { format: FORMAT, version: 1, kind, payload, ...extra };
  const sha256 = await sha256Text(canonical(payload));
  return { ...body, sha256 };
}

export async function verifyPack(parsed) {
  if (!parsed || parsed.format !== FORMAT || !parsed.payload || !parsed.sha256) {
    throw new Error("這不是可核對雜湊的 DaiOne 分享檔。");
  }
  const actual = await sha256Text(canonical(parsed.payload));
  if (actual !== parsed.sha256) throw new Error("雜湊不符，檔案可能不完整或已被修改。未匯入。");
  return parsed;
}

export function downloadJson(filename, data, pretty = true) {
  const blob = new Blob([JSON.stringify(data, null, pretty ? 2 : 0)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export async function shareJson(filename, data) {
  const text = JSON.stringify(data);
  const file = new File([text], filename, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  downloadJson(filename, data, false);
  return "downloaded";
}

const COUNTY_LAYERS = ["shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals", "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water", "gas"];

const HANDBOOK_KEEP = /配售|供水|停水|避難|警報|避難包|通訊|物資/;

function sameCounty(recordCounty, county) {
  const a = String(recordCounty || "").replaceAll("臺", "台");
  const b = String(county || "").replaceAll("臺", "台");
  return a === b || a.startsWith(b) || b.startsWith(a);
}

export function buildCountyPayload(bundle, county, extras = {}) {
  const layers = {};
  for (const key of COUNTY_LAYERS) {
    const records = (bundle?.[key + ".json"]?.records || []).filter((rec) => sameCounty(rec.county || rec.c, county));
    layers[key] = records.map((rec) => ({
      id: rec.id,
      n: rec.name || rec.n,
      a: rec.address || rec.a || "",
      c: rec.county || rec.c || "",
      t: rec.town || rec.t || "",
      x: Number.isFinite(rec.lon) ? rec.lon : rec.x ?? null,
      y: Number.isFinite(rec.lat) ? rec.lat : rec.y ?? null,
      s: rec.sourceId || rec.s || "",
      q: rec.coordQuality || rec.q || "",
      ph: rec.phone || rec.ph || "",
      g: rec.grade || rec.g || "",
    }));
  }
  const countyFeature = (bundle?.["boundary-county.geojson"]?.features || []).find(
    (feat) => (feat.properties?.COUNTYNAME || feat.properties?.name) === county,
  );
  const handbookPages = (bundle?.["handbook-pages.json"]?.pages || [])
    .filter((page) => HANDBOOK_KEEP.test(page.text || "") || HANDBOOK_KEEP.test(page.title || ""))
    .map((page) => ({
      id: page.id,
      title: page.title,
      text: page.text,
      page: page.page,
      sourceTitle: page.sourceTitle,
      agency: page.agency,
      url: page.url,
      verbatim: true,
    }));
  return {
    county,
    dataVersion: bundle?.manifest?.version || "",
    generatedAt: bundle?.manifest?.generatedAt || "",
    layers,
    boundary: countyFeature || null,
    sources: bundle?.["sources.json"] || {},
    handbookPages,
    guideCards: extras.guideCards || [],
    alertCards: extras.alertCards || [],
    supplyGaps: bundle?.manifest?.supplyGaps || [],
    basemap: extras.basemap || null,
    family: extras.family || null,
  };
}

export function packToBundle(payload) {
  const bundle = {
    manifest: {
      version: payload.dataVersion || "側載縣市包",
      generatedAt: payload.generatedAt || "",
      staleAfterDays: 180,
      sideLoadedCounty: payload.county,
      supplyGaps: payload.supplyGaps || [],
      packBasemap: payload.basemap || null,
    },
    "sources.json": payload.sources || {},
    "boundary-county.geojson": { type: "FeatureCollection", features: payload.boundary ? [payload.boundary] : [] },
    "handbook-pages.json": { pages: payload.handbookPages || [], count: (payload.handbookPages || []).length },
    packGuides: payload.guideCards || [],
    packAlerts: payload.alertCards || [],
  };
  for (const [key, records] of Object.entries(payload.layers || {})) {
    bundle[key + ".json"] = { layer: key, records: records || [] };
  }
  return bundle;
}
