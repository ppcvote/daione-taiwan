/** Build a small prefix map and serialized MiniSearch indexes.
 * Skips quietly when official data files are not present, so CI can still build the shell.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { GUIDES } from "../src/guides.js";
import { ALERT_CARDS, QUICK_CARDS } from "../src/cards.js";
import { HOSPITAL_ALIASES, LANDMARK_ALIASES, norm } from "../src/aliases.js";
import { buildIndex, makeDocs } from "../src/search.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public/data");
const assetDir = join(root, "public/__cursor/assets/data");

const LAYERS = [
  "shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals",
  "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water", "gas",
];

function expand(raw) {
  raw.records = (raw.records || []).map((rec) => ({
    id: rec.id,
    name: rec.n || rec.name,
    address: rec.a || rec.address,
    county: rec.c || rec.county,
    town: rec.t || rec.town || "",
    village: rec.v || rec.village || "",
    lon: rec.x ?? rec.lon,
    lat: rec.y ?? rec.lat,
    alias: rec.al || rec.alias || "",
    placement: rec.pl || rec.placement || "",
    grade: rec.g || rec.grade || "",
    hazards: rec.hz || rec.hazards || "",
  }));
  return raw;
}

function loadBundle() {
  if (!existsSync(join(dataDir, "hospitals.json"))) return null;
  const bundle = {};
  const handbook = join(dataDir, "handbook-pages.json");
  if (existsSync(handbook)) bundle["handbook-pages.json"] = JSON.parse(readFileSync(handbook, "utf8"));
  for (const key of LAYERS) {
    const path = join(dataDir, key + ".json");
    if (existsSync(path)) bundle[key + ".json"] = expand(JSON.parse(readFileSync(path, "utf8")));
  }
  return bundle;
}

function guides() {
  return [
    ...GUIDES,
    ...QUICK_CARDS.map((card) => ({
      id: card.id,
      title: card.title,
      sections: card.steps.map((step) => ({ heading: card.title, quote: step.text, source: step.source })),
    })),
    ...ALERT_CARDS.map((card) => ({ id: card.id, title: card.title, sections: card.sections })),
  ];
}

function hitOf(rec, layer) {
  return {
    id: rec.id,
    kind: "place",
    title: rec.name,
    county: rec.county || "",
    layer,
    lon: rec.lon,
    lat: rec.lat,
    alias: rec.alias || "",
  };
}

function addKey(map, key, hit) {
  const n = norm(key);
  if (n.length < 2) return;
  const list = map.get(n) || [];
  if (!list.some((row) => row.id === hit.id)) list.push(hit);
  map.set(n, list.slice(0, 8));
}

function buildPrefix(bundle) {
  const map = new Map();
  const hospitals = bundle["hospitals.json"]?.records || [];
  for (const rec of hospitals) {
    const hit = hitOf(rec, "hospitals");
    addKey(map, rec.name, hit);
    for (const alias of HOSPITAL_ALIASES) {
      if (norm(alias.title) === norm(rec.name)) {
        for (const key of alias.keys) addKey(map, key, hit);
      }
    }
  }
  for (const rec of bundle["landmarks.json"]?.records || []) {
    const hit = hitOf(rec, "landmarks");
    addKey(map, rec.name, hit);
    for (const alias of LANDMARK_ALIASES) {
      if (norm(alias.title) === norm(rec.name)) {
        for (const key of alias.keys) addKey(map, key, hit);
      }
    }
  }
  for (const rec of bundle["stations.json"]?.records || []) {
    addKey(map, rec.name, hitOf(rec, "stations"));
  }
  const entries = {};
  for (const [key, hits] of map) entries[key] = hits;
  return { version: 1, entries };
}

function writeIndex(path, docs) {
  const mini = buildIndex(docs);
  const json = JSON.stringify(mini.toJSON());
  writeFileSync(path, gzipSync(json));
  return { docs: docs.length, gzip: gzipSync(json).length };
}

function countyBundle(bundle, county) {
  const next = { "handbook-pages.json": bundle["handbook-pages.json"] };
  for (const key of LAYERS) {
    const records = (bundle[key + ".json"]?.records || []).filter((rec) => !rec.county || rec.county === county);
    next[key + ".json"] = { records };
  }
  return next;
}

function copyOut(from, name) {
  if (!existsSync(assetDir)) return;
  mkdirSync(join(assetDir, "search"), { recursive: true });
  copyFileSync(from, join(assetDir, "search", name));
}

const bundle = loadBundle();
if (!bundle) {
  console.log("search index skipped: official data files are not in public/data");
  process.exit(0);
}

const prefix = buildPrefix(bundle);
const prefixPath = join(root, "src/prefix-map.json");
writeFileSync(prefixPath, JSON.stringify(prefix));
mkdirSync(join(dataDir, "search"), { recursive: true });
writeFileSync(join(dataDir, "search/prefix-map.json"), JSON.stringify(prefix));
copyOut(join(dataDir, "search/prefix-map.json"), "prefix-map.json");

const guideList = guides();
const coreDocs = makeDocs(bundle, guideList);
const corePath = join(dataDir, "search/core.json.pgz");
const coreInfo = writeIndex(corePath, coreDocs);
copyOut(corePath, "core.json.pgz");

const counties = [...new Set(LAYERS.flatMap((key) => (bundle[key + ".json"]?.records || []).map((rec) => rec.county).filter(Boolean)))];
const countyInfo = [];
for (const county of counties) {
  const docs = makeDocs(countyBundle(bundle, county), guideList);
  const name = `county-${county}.json.pgz`;
  const path = join(dataDir, "search", name);
  countyInfo.push({ county, ...writeIndex(path, docs) });
  copyOut(path, name);
}

console.log(JSON.stringify({
  prefixKeys: Object.keys(prefix.entries).length,
  core: coreInfo,
  counties: countyInfo.length,
  largestCounty: countyInfo.sort((a, b) => b.gzip - a.gzip)[0] || null,
}));
