import MiniSearch from "minisearch";
import { SYNONYMS } from "./guides.js";
import { aliasForTitle, norm, resolveAlias, stationAliasTitle } from "./aliases.js";

const CJK = /[\u3400-\u9fff]/;

export const TYPE_FILTERS = [
  ["", "全部"],
  ["shelters", "避難所"],
  ["airraid", "防空"],
  ["aed", "AED"],
  ["hospitals", "醫院"],
  ["fire", "消防"],
  ["supply", "配售站"],
  ["water", "供水站"],
];

const LAYER_SEARCH_TEXT = {
  shelters: "避難收容處所 避難所 避難 收容",
  airraid: "防空避難 防空洞 防空 地下室",
  aed: "AED 急救",
  fire: "消防 消防隊",
  police: "警察 派出所",
  eoc: "應變中心",
  hospitals: "急救責任醫院 醫院 急救 緊急醫療",
  "nuclear-assembly": "核安集結點 核安 核子事故",
  "nuclear-shelter": "核安收容處所 核安 核子事故",
  stations: "車站 臺鐵 高鐵",
  landmarks: "地標",
  supply: "配售站 民生必需品 物資",
  water: "供水站 緊急供水 取水 臨時供水 備用水井 取水點",
  gas: "加油站 中油",
};

export function tokenize(text) {
  const input = String(text || "").toLowerCase().replaceAll("臺", "台");
  const tokens = [];
  let cjk = [];
  let latin = "";
  const flushCjk = () => {
    if (cjk.length === 1) tokens.push(cjk[0]);
    for (let i = 0; i < cjk.length - 1; i += 1) tokens.push(cjk[i] + cjk[i + 1]);
    cjk = [];
  };
  const flushLatin = () => {
    if (latin) tokens.push(latin);
    latin = "";
  };
  for (const ch of input) {
    if (CJK.test(ch)) {
      flushLatin();
      cjk.push(ch);
    } else if (/[a-z0-9]/.test(ch)) {
      flushCjk();
      latin += ch;
    } else {
      flushCjk();
      flushLatin();
    }
  }
  flushCjk();
  flushLatin();
  return tokens;
}

export function expandQuery(query) {
  let extra = "";
  for (const [key, values] of Object.entries(SYNONYMS)) {
    if (query.includes(key)) extra += " " + values.join(" ");
  }
  return (query + " " + extra).trim();
}

export function hospitalAlias(name) {
  return aliasForTitle(name, "hospitals");
}

export function makeDocs(bundle, guides = []) {
  const docs = [];
  const layers = [
    "shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals",
    "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water", "gas",
  ];
  for (const key of layers) {
    for (const rec of bundle[key + ".json"]?.records || []) {
      const alias = [rec.alias || rec.al || "", aliasForTitle(rec.name, key)].filter(Boolean).join(" ");
      const stationBits = key === "stations" ? stationAliasTitle(rec.name, String(rec.id || "").startsWith("hsr-") ? "hsr" : "tra") : "";
      docs.push({
        id: rec.id,
        kind: "place",
        layer: key,
        title: rec.name,
        text: [rec.name, rec.address, rec.county, rec.town, rec.village, rec.placement, rec.grade, rec.hazards, LAYER_SEARCH_TEXT[key] || key, alias, stationBits].filter(Boolean).join(" "),
        county: rec.county || "",
        alias,
        lon: rec.lon,
        lat: rec.lat,
      });
    }
  }
  for (const guide of guides) {
    docs.push({
      id: "guide-" + guide.id,
      kind: "guide",
      layer: "guide",
      title: guide.title,
      text: (guide.sections || []).map((s) => s.heading + " " + s.quote).join(" "),
      source: guide.sections?.[0]?.source || "",
      county: "",
      alias: "",
    });
  }
  for (const page of bundle["handbook-pages.json"]?.pages || []) {
    docs.push({
      id: page.id,
      kind: "handbook",
      layer: "handbook",
      title: page.title,
      text: page.text,
      source: `${page.sourceTitle} 第 ${page.page} 頁`,
      page: page.page,
      county: "",
      alias: "",
    });
  }
  return docs;
}

export const INDEX_OPTIONS = {
  fields: ["title", "text", "county", "alias"],
  storeFields: ["id", "kind", "title", "county", "layer", "lon", "lat", "page", "source", "alias"],
  tokenize,
  searchOptions: { tokenize, prefix: true, fuzzy: 0.1, boost: { title: 4, alias: 3 } },
};

export function buildIndex(docs) {
  const mini = new MiniSearch(INDEX_OPTIONS);
  const seen = new Map();
  const unique = docs.map((doc) => {
    const count = (seen.get(doc.id) || 0) + 1;
    seen.set(doc.id, count);
    return count === 1 ? doc : { ...doc, id: `${doc.id}-${count}` };
  });
  mini.addAll(unique);
  return mini;
}

const COUNTIES = ["台北市", "新北市", "桃園市", "台中市", "台南市", "高雄市", "基隆市", "新竹市", "新竹縣", "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣", "台東縣", "澎湖縣", "金門縣", "連江縣"];

function countyQuery(qn) {
  const bare = qn.replace(/[市縣]$/, "");
  if (bare.length < 2) return "";
  const hit = COUNTIES.find((county) => county === qn || county.replace(/[市縣]$/, "") === bare);
  return hit ? hit.replace(/[市縣]$/, "") : "";
}

function typeIntent(qn) {
  if (/避難所|避難收容/.test(qn)) return "shelters";
  if (/防空洞|防空/.test(qn)) return "airraid";
  if (qn === "aed" || qn.includes("aed")) return "aed";
  if (/醫院|急救責任/.test(qn)) return "hospitals";
  if (/消防/.test(qn)) return "fire";
  if (/車站|火車站/.test(qn)) return "stations";
  if (/配售/.test(qn)) return "supply";
  if (/供水站|取水站|緊急供水|備用水井|取水點/.test(qn)) return "water";
  if (/加油站/.test(qn)) return "gas";
  return "";
}

export function searchIndex(mini, query, limit = 40, options = {}) {
  if (!mini || !String(query || "").trim()) return [];
  const raw = String(query).trim();
  const alias = resolveAlias(raw);
  const qn = norm(raw);
  const intent = options.layer || typeIntent(qn) || (alias?.type === "exact" && alias.title.includes("醫院") ? "hospitals" : "") || (alias?.type === "group" ? "hospitals" : "") || (alias?.type === "station-ambiguous" ? "stations" : "");
  const searchQuery = alias?.type === "exact" ? `${raw} ${alias.title}` : alias?.type === "group" ? `${raw} ${alias.needle}` : alias?.type === "station-ambiguous" ? "臺北 高鐵台北站 車站" : raw;
  const hasCjk = /[\u3400-\u9fff]/.test(raw);
  const searchOptions = { fuzzy: hasCjk ? false : 0.15, prefix: true };
  let hits = mini.search(expandQuery(searchQuery), searchOptions);
  if (hasCjk && hits.length === 0 && raw.length >= 3) {
    hits = mini.search(expandQuery(raw), { fuzzy: 0.25, prefix: true });
  }
  const core = qn.replace(/附近|避難所|醫院|急救|防空洞/g, "");
  const countyIntent = countyQuery(qn);
  const wantedLayer = options.layer || "";
  const ranked = hits
    .map((hit) => {
      const title = norm(hit.title);
      const county = norm(hit.county);
      const aliasText = norm(hit.alias);
      let rank = hit.score || 0;
      if (title === qn) rank += 2400;
      if (title.startsWith(qn) && qn.length >= 2) rank += 900;
      if (title.includes(qn) || county.includes(qn)) rank += 700;
      if (aliasText.split(/\s+/).includes(qn) || aliasText.includes(qn)) rank += 1200;
      if (core.length >= 2 && (title.includes(core) || county.includes(core) || aliasText.includes(core))) rank += 280;
      if (alias?.type === "exact" && title === norm(alias.title)) rank += 6000;
      if (alias?.type === "exact" && hit.layer !== "hospitals" && hit.layer !== "landmarks" && title.includes(qn)) rank -= 1800;
      if (alias?.type === "group" && hit.layer === "hospitals" && title.includes(norm(alias.needle))) rank += 3200;
      if (alias?.type === "group" && hit.layer !== "hospitals") rank -= 1600;
      if (alias?.type === "station-ambiguous" && hit.layer === "stations" && (title === "台北" || title === "高鐵台北站")) rank += 5000;
      if (intent && hit.layer === intent) rank += 2200;
      if (intent && hit.kind === "place" && hit.layer !== intent) rank -= 1400;
      if (qn.includes("醫院") && hit.layer === "hospitals") rank += 800;
      if (qn.includes("醫院") && hit.layer !== "hospitals" && hit.kind === "place") rank -= 900;
      if (countyIntent && county.includes(countyIntent)) {
        if (hit.layer === "shelters") rank += 360;
        else if (hit.layer === "airraid") rank += 280;
        else if (hit.layer === "hospitals") rank += 40;
      }
      return { ...hit, rank };
    })
    .filter((hit) => !wantedLayer || hit.layer === wantedLayer)
    .sort((a, b) => b.rank - a.rank || String(a.title).localeCompare(String(b.title), "zh-Hant"));
  if (!wantedLayer && (qn === "急救" || qn === "aed")) return mixLayers(ranked, ["aed", "hospitals"], limit);
  return ranked.slice(0, limit);
}

export function searchNote(query) {
  return resolveAlias(query)?.note || "";
}

/** Instant hits for common names. The map is built from official facility titles. */
export function prefixHits(map, query, limit = 12, layer = "") {
  const q = norm(query);
  if (!map?.entries || q.length < 2) return [];
  const exact = map.entries[q];
  if (exact?.length) return exact.filter((hit) => !layer || hit.layer === layer).slice(0, limit);
  const found = [];
  const seen = new Set();
  for (const [key, hits] of Object.entries(map.entries)) {
    if (!(key.startsWith(q) || (q.startsWith(key) && key.length >= 2))) continue;
    for (const hit of hits) {
      if (layer && hit.layer !== layer) continue;
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      found.push(hit);
      if (found.length >= limit) return found;
    }
  }
  return found;
}

export function loadSerializedIndex(json) {
  return MiniSearch.loadJSON(typeof json === "string" ? json : JSON.stringify(json), INDEX_OPTIONS);
}

function mixLayers(ranked, layers, limit) {
  const picked = [];
  const used = new Set();
  const buckets = layers.map((layer) => ranked.filter((hit) => hit.layer === layer));
  let index = 0;
  while (picked.length < limit && buckets.some((bucket) => index < bucket.length)) {
    for (const bucket of buckets) {
      if (index < bucket.length && picked.length < limit) {
        picked.push(bucket[index]);
        used.add(bucket[index].id);
      }
    }
    index += 1;
  }
  for (const hit of ranked) {
    if (picked.length >= limit) break;
    if (!used.has(hit.id)) picked.push(hit);
  }
  return picked;
}
