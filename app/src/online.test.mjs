import assert from "node:assert/strict";
import test from "node:test";
import { countVisit, offlineStatus, shouldOfferCountyPack } from "./online.js";
import { firstPackBytes, formatPackSize } from "./download.js";

test("quiet status names online mode until a pack is stored", () => {
  assert.equal(offlineStatus({ online: true, packReady: false }), "線上模式，尚未離線");
  assert.equal(offlineStatus({ online: false, packReady: true }), "已可離線");
  assert.equal(offlineStatus({ online: false, packReady: false }), "尚未離線");
});

test("county pack offer waits for a second visit or a nearby lookup", () => {
  assert.equal(shouldOfferCountyPack({ visits: 1, nearbyOk: false, packReady: false, dismissed: false }), false);
  assert.equal(shouldOfferCountyPack({ visits: 2, nearbyOk: false, packReady: false, dismissed: false }), true);
  assert.equal(shouldOfferCountyPack({ visits: 1, nearbyOk: true, packReady: false, dismissed: false }), true);
  assert.equal(shouldOfferCountyPack({ visits: 2, nearbyOk: true, packReady: true, dismissed: false }), true);
  assert.equal(shouldOfferCountyPack({ visits: 2, nearbyOk: true, packReady: true, dismissed: true }), false);
});

test("visit count rises once per session", () => {
  const store = new Map();
  const session = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const sess = { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, v) };
  assert.equal(countVisit(storage, sess), 1);
  assert.equal(countVisit(storage, sess), 1);
});

test("county pack size uses the manifest byte counts", () => {
  const manifest = {
    tiers: {
      first: {
        boundary: "b",
        counties: { 臺北市: { files: { airraid: "a", shelters: "s", aed: "d" } } },
        fallback: { files: { airraid: "fa", shelters: "fs" } },
      },
    },
    packFiles: [
      { path: "b", bytes: 10 },
      { path: "a", bytes: 20 },
      { path: "s", bytes: 30 },
      { path: "d", bytes: 40 },
    ],
  };
  assert.equal(firstPackBytes(manifest, "臺北市", false), 100);
  assert.match(formatPackSize(575102), /575,102/);
});
