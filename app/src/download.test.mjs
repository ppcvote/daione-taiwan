import test from "node:test";
import assert from "node:assert/strict";
import { bundleHasCore, firstPackPaths, optionalPackPath } from "./download.js";

const manifest = {
  tiers: {
    first: {
      boundary: "packs/first/boundary-county.geojson.pgz",
      counties: {
        臺北市: {
          files: {
            airraid: "packs/first/taipei/airraid.json.pgz",
            shelters: "packs/first/taipei/shelters.json.pgz",
            aed: "packs/first/taipei/aed.json.pgz",
          },
        },
      },
      fallback: {
        files: {
          airraid: "packs/fallback/airraid.json.pgz",
          shelters: "packs/fallback/shelters.json.pgz",
        },
      },
    },
    optional: { files: ["packs/optional/gas.json.pgz"] },
  },
  packFiles: [{ path: "packs/optional/gas.json.pgz", logical: "gas.json" }],
};

test("county first pack stays inside that county", () => {
  assert.deepEqual(firstPackPaths(manifest, "臺北市", false), [
    "packs/first/boundary-county.geojson.pgz",
    "packs/first/taipei/airraid.json.pgz",
    "packs/first/taipei/shelters.json.pgz",
    "packs/first/taipei/aed.json.pgz",
  ]);
});

test("unknown county uses the nationwide fallback pack", () => {
  assert.deepEqual(firstPackPaths(manifest, "", true), [
    "packs/first/boundary-county.geojson.pgz",
    "packs/fallback/airraid.json.pgz",
    "packs/fallback/shelters.json.pgz",
  ]);
});

test("optional pack path resolves from the logical file name", () => {
  assert.equal(optionalPackPath(manifest, "gas.json"), "packs/optional/gas.json.pgz");
});

test("a first-pack bundle is not treated as the nationwide core", () => {
  assert.equal(bundleHasCore({ "shelters.json": { records: [] }, "aed.json": { records: [] } }), false);
  assert.equal(bundleHasCore({ "fire.json": { records: [] } }), true);
});
