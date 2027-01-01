import assert from "node:assert/strict";
import test from "node:test";
import { EMERGENCY_NUMBERS, featureCentroid, posterGroups, posterHtml, villageIndex } from "./poster.js";

const geo = {
  features: [{
    type: "Feature",
    properties: { COUNTYNAME: "臺北市", TOWNNAME: "中正區", VILLNAME: "測試里" },
    geometry: { type: "Polygon", coordinates: [[[121.5, 25], [121.6, 25], [121.6, 25.1], [121.5, 25.1], [121.5, 25]]] },
  }],
};

test("village picker lists county, town, and village", () => {
  const index = villageIndex(geo);
  assert.deepEqual(index.counties, ["臺北市"]);
  assert.deepEqual(index.towns["臺北市"], ["中正區"]);
  assert.equal(index.villages["臺北市\t中正區"][0].name, "測試里");
  const center = featureCentroid(geo.features[0]);
  assert.ok(Math.abs(center.lon - 121.55) < 0.001);
  assert.ok(Math.abs(center.lat - 25.05) < 0.001);
});

test("poster lists official nearby points and verified numbers", () => {
  const groups = posterGroups({
    "airraid.json": { records: [{ name: "防空甲", address: "臺北市", lat: 25.05, lon: 121.55 }] },
    "shelters.json": { records: [{ name: "收容甲", address: "臺北市", lat: 25.051, lon: 121.55 }] },
    "aed.json": { records: [{ name: "AED 甲", address: "臺北市", lat: 25.052, lon: 121.55 }] },
    "hospitals.json": { records: [{ name: "醫院甲", address: "臺北市", lat: 25.053, lon: 121.55 }] },
  }, { lat: 25.05, lon: 121.55 });
  const html = posterHtml({
    title: "臺北市中正區測試里防災海報",
    pointLabel: "村里中心",
    groups,
    generatedAt: "2027-01-01",
    appUrl: "https://example.test/",
    paper: "A3",
  });
  assert.match(html, /A3/);
  assert.match(html, /防空甲/);
  assert.match(html, /收容甲/);
  assert.match(html, /110/);
  assert.match(html, /119/);
  assert.match(html, /112/);
  assert.match(html, /1999/);
  assert.match(html, /<svg/);
  assert.equal(EMERGENCY_NUMBERS.length, 4);
});
