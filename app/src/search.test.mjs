import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { GUIDES } from "./guides.js";
import { buildIndex, makeDocs, prefixHits, searchIndex } from "./search.js";
import prefixMap from "./prefix-map.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../public/data");
const fixturePath = join(here, "search-fixture.json");

function expand(raw) {
  raw.records = (raw.records || []).map((rec) => ({
    id: rec.id,
    name: rec.n || rec.name,
    address: rec.a || rec.address,
    county: rec.c || rec.county,
    town: rec.t || rec.town || "",
    lon: rec.x ?? rec.lon,
    lat: rec.y ?? rec.lat,
    alias: rec.al || rec.alias || "",
  }));
  return raw;
}

function loadBundle() {
  const files = [
    "shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals",
    "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water",
  ];
  const source = existsSync(join(root, "handbook-pages.json")) ? root : null;
  const fixture = source ? null : JSON.parse(readFileSync(fixturePath, "utf8"));
  const bundle = {
    "handbook-pages.json": source
      ? JSON.parse(readFileSync(join(root, "handbook-pages.json"), "utf8"))
      : fixture["handbook-pages.json"],
  };
  for (const key of files) {
    const raw = source
      ? JSON.parse(readFileSync(join(root, key + ".json"), "utf8"))
      : (fixture[key + ".json"] || { records: [] });
    bundle[key + ".json"] = expand(raw);
  }
  return bundle;
}

const mini = buildIndex(makeDocs(loadBundle(), GUIDES));

function top(query, n = 5, layer = "") {
  return searchIndex(mini, query, n, { layer });
}

test("prefix map answers 台大醫院 before the full index", () => {
  const hits = prefixHits(prefixMap, "台大醫院");
  assert.equal(hits[0].title, "國立台灣大學醫學院附設醫院");
  assert.equal(prefixHits(prefixMap, "臺大醫院")[0].title, "國立台灣大學醫學院附設醫院");
});

test("台大醫院 ranks the main NTU hospital first", () => {
  const hits = top("台大醫院");
  assert.equal(hits[0].layer, "hospitals");
  assert.equal(hits[0].title, "國立台灣大學醫學院附設醫院");
});

test("臺大醫院 is treated the same as 台大醫院", () => {
  const hits = top("臺大醫院");
  assert.equal(hits[0].title, "國立台灣大學醫學院附設醫院");
});

test("成大醫院 ranks the main NCKU hospital first", () => {
  const hits = top("成大醫院");
  assert.equal(hits[0].layer, "hospitals");
  assert.equal(hits[0].title, "國立成功大學醫學院附設醫院");
});

test("榮總 lists veterans hospitals and does not treat a shelter name as the hospital", () => {
  const hits = top("榮總", 8);
  assert.equal(hits[0].layer, "hospitals");
  assert.match(hits[0].title, /榮民總醫院/);
  assert.ok(hits.filter((hit) => hit.layer === "hospitals").length >= 3);
});

test("長庚 and 馬偕 keep emergency hospitals ahead of shelter names", () => {
  assert.equal(top("長庚")[0].layer, "hospitals");
  assert.equal(top("馬偕")[0].layer, "hospitals");
});

test("中正紀念堂 ranks the official landmark first", () => {
  const hits = top("中正紀念堂");
  assert.equal(hits[0].title, "國立中正紀念堂");
  assert.equal(hits[0].layer, "landmarks");
});

test("台北車站 returns official rail stations", () => {
  const hits = top("台北車站", 6);
  const titles = hits.map((hit) => hit.title);
  assert.ok(titles.includes("臺北") || titles.includes("高鐵台北站"));
  assert.equal(hits[0].layer, "stations");
});

test("type chip limits results to hospitals", () => {
  const hits = top("台大醫院", 8, "hospitals");
  assert.ok(hits.length > 0);
  assert.ok(hits.every((hit) => hit.layer === "hospitals"));
});

test("避難所 and 防空洞 keep their facility types", () => {
  assert.equal(top("附近避難所")[0].layer, "shelters");
  assert.equal(top("防空洞")[0].layer, "airraid");
});

test("配售站 search stays on the official supply layer", () => {
  const hits = top("配售站", 5);
  assert.ok(hits.length > 0);
  assert.equal(hits[0].layer, "supply");
});

test("spoken terms 沒水 and 病院 still reach official water and hospital text", () => {
  const water = top("沒水", 8);
  assert.ok(water.some((hit) => /停水|供水|取水/.test(`${hit.title} ${hit.source || ""}`)));
  const hospital = top("病院", 8);
  assert.ok(hospital.some((hit) => hit.layer === "hospitals" || /醫院/.test(hit.title)));
});
