import assert from "node:assert/strict";
import test from "node:test";
import { alertLines, nearbyForSheet, sheetHtml } from "./printsheet.js";

test("print sheet lists nearest official points and family card", () => {
  const bundle = {
    "shelters.json": { records: [{ id: "s1", name: "收容甲", address: "臺北市中正區", lat: 25.03, lon: 121.52 }] },
    "airraid.json": { records: [{ id: "a1", name: "防空甲", address: "臺北市中正區", lat: 25.031, lon: 121.521 }] },
    "aed.json": { records: [{ id: "d1", name: "AED 甲", address: "臺北市中正區", lat: 25.032, lon: 121.522 }] },
    "hospitals.json": { records: [{ id: "h1", name: "醫院甲", address: "臺北市中正區", lat: 25.033, lon: 121.523 }] },
  };
  const groups = nearbyForSheet(bundle, { lat: 25.03, lon: 121.52, label: "測試位置" });
  assert.equal(groups.length, 4);
  assert.equal(groups[0].items[0].name, "收容甲");
  const html = sheetHtml({
    here: { label: "測試位置" },
    groups,
    family: { members: "王小明", meet1: "學校" },
    generatedAt: "2026-12-31",
    version: "test",
  });
  assert.match(html, /收容甲/);
  assert.match(html, /王小明/);
  assert.match(html, /A4/);
  assert.ok(alertLines().length >= 3);
});
