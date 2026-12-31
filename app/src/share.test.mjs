import assert from "node:assert/strict";
import test from "node:test";
import { buildCountyPayload, canonical, sha256Text, verifyPack, wrapPack } from "./share.js";

test("family pack verifies and rejects a changed payload", async () => {
  const pack = await wrapPack("family", { members: "王小明", meet1: "學校" });
  const ok = await verifyPack(pack);
  assert.equal(ok.payload.members, "王小明");
  await assert.rejects(() => verifyPack({ ...pack, payload: { members: "被改過" } }), /雜湊不符/);
});

test("county pack keeps only the selected county", async () => {
  const payload = buildCountyPayload({
    manifest: { version: "test", generatedAt: "2026-12-31" },
    "shelters.json": { records: [
      { id: "a", name: "甲", county: "臺北市", lon: 121.5, lat: 25.0 },
      { id: "b", name: "乙", county: "高雄市", lon: 120.3, lat: 22.6 },
    ] },
    "boundary-county.geojson": { features: [{ properties: { COUNTYNAME: "臺北市" }, geometry: { type: "Point", coordinates: [121.5, 25] } }] },
    "sources.json": {},
  }, "臺北市");
  assert.equal(payload.layers.shelters.length, 1);
  assert.equal(payload.layers.shelters[0].n, "甲");
  const pack = await wrapPack("county", payload, { county: "臺北市" });
  assert.equal(pack.sha256, await sha256Text(canonical(payload)));
});

test("county pack carries handbook excerpts and optional basemap hash", async () => {
  const payload = buildCountyPayload({
    manifest: { version: "test", generatedAt: "2026-12-31", supplyGaps: [{ county: "雲林縣", topic: "配售站", reason: "403" }] },
    "shelters.json": { records: [{ id: "a", name: "甲", county: "臺北市", lon: 121.5, lat: 25 }] },
    "supply.json": { records: [{ id: "s", name: "配售", county: "臺北市", lon: 121.5, lat: 25 }] },
    "handbook-pages.json": { pages: [
      { id: "p14", title: "全民國防應變手冊 第 14 頁", text: "民生必需品配售站", page: 14, sourceTitle: "全民國防應變手冊" },
      { id: "p25", title: "敵我識別", text: "服裝識別", page: 25, sourceTitle: "全民國防應變手冊" },
    ] },
    "boundary-county.geojson": { features: [] },
    "sources.json": {},
  }, "臺北市", {
    guideCards: [{ id: "ration", title: "民生必需品配售" }],
    basemap: { path: "basemap/taipei.pmtiles", sha256: "abc", bytes: 12 },
  });
  assert.equal(payload.layers.supply.length, 1);
  assert.equal(payload.handbookPages.length, 1);
  assert.equal(payload.handbookPages[0].page, 14);
  assert.equal(payload.basemap.sha256, "abc");
  const pack = await wrapPack("county", payload, { county: "臺北市" });
  const verified = await verifyPack(pack);
  assert.equal(verified.payload.guideCards[0].title, "民生必需品配售");
  assert.equal(payload.family, null);
});

test("county pack includes the family plan only when the caller passes it", () => {
  const payload = buildCountyPayload({
    manifest: { version: "test", generatedAt: "2026-12-31" },
    "shelters.json": { records: [] },
    "boundary-county.geojson": { features: [] },
    "sources.json": {},
  }, "臺北市", { family: { members: "王小明", meet1: "學校" } });
  assert.equal(payload.family.members, "王小明");
});
