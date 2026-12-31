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
