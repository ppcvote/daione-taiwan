import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { GUIDES } from "./guides.js";
import { buildIndex, makeDocs, searchIndex } from "./search.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../public/data");

function loadBundle() {
  const files = [
    "shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals",
    "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water",
  ];
  const bundle = { "handbook-pages.json": JSON.parse(readFileSync(join(root, "handbook-pages.json"), "utf8")) };
  for (const key of files) {
    const raw = JSON.parse(readFileSync(join(root, key + ".json"), "utf8"));
    raw.records = (raw.records || []).map((rec) => ({
      id: rec.id,
      name: rec.n,
      address: rec.a,
      county: rec.c,
      town: rec.t || "",
      lon: rec.x,
      lat: rec.y,
      alias: rec.al || "",
    }));
    bundle[key + ".json"] = raw;
  }
  return bundle;
}

const mini = buildIndex(makeDocs(loadBundle(), GUIDES));

function top(query, n = 5, layer = "") {
  return searchIndex(mini, query, n, { layer });
}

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
