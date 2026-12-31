import MiniSearch from "minisearch";
import { SYNONYMS } from "./guides.js";

const CJK = /[\u3400-\u9fff]/;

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

export function buildIndex(docs) {
  const mini = new MiniSearch({
    fields: ["title", "text", "county"],
    storeFields: ["id", "kind", "title", "county", "layer", "lon", "lat", "page", "source", "alias"],
    tokenize,
    searchOptions: { tokenize, prefix: true, fuzzy: 0.1, boost: { title: 2 } },
  });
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

export function searchIndex(mini, query, limit = 40) {
  if (!mini || !query.trim()) return [];
  const raw = query.trim();
  const hasCjk = /[\u3400-\u9fff]/.test(raw);
  const options = { fuzzy: hasCjk ? false : 0.15, prefix: true };
  let hits = mini.search(expandQuery(raw), options);
  if (hasCjk && hits.length === 0 && raw.length >= 3) {
    hits = mini.search(expandQuery(raw), { fuzzy: 0.25, prefix: true });
  }
  const norm = (value) => String(value || "").toLowerCase().replaceAll("臺", "台");
  const qn = norm(raw);
  const core = qn.replace(/附近|避難所|醫院|急救|防空洞/g, "");
  const countyIntent = countyQuery(qn);
  const ranked = hits
    .map((hit) => {
      const title = norm(hit.title);
      const county = norm(hit.county);
      const alias = norm(hit.alias);
      let rank = hit.score || 0;
      if (title === qn) rank += 1600;
      if (title.includes(qn) || county.includes(qn)) rank += 1000;
      if (core.length >= 2 && (title.includes(core) || county.includes(core) || alias.includes(core))) rank += 400;
      if (core.length >= 2 && alias.split(/\s+/).includes(core)) rank += 160;
      if (qn.includes("醫院") && hit.layer === "hospitals") rank += 120;
      if (hit.layer === "hospitals" && qn.length >= 2 && title.includes(qn) && title !== qn) rank += 80;
      if (countyIntent && county.includes(countyIntent)) {
        if (hit.layer === "shelters") rank += 360;
        else if (hit.layer === "airraid") rank += 280;
        else if (hit.layer === "hospitals") rank += 40;
      }
      return { ...hit, rank };
    })
    .sort((a, b) => b.rank - a.rank);
  if (qn === "急救" || qn === "aed") return mixLayers(ranked, ["aed", "hospitals"], limit);
  return ranked.slice(0, limit);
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
