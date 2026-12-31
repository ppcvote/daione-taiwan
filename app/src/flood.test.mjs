import assert from "node:assert/strict";
import test from "node:test";
import { floodAt, floodShelters, floodSummary } from "./flood.js";

const geo = {
  type: "FeatureCollection",
  features: [{
    type: "Feature",
    properties: { depth: "0.5-1", scenario: "24h350" },
    geometry: {
      type: "Polygon",
      coordinates: [[[121.5, 25.0], [121.6, 25.0], [121.6, 25.1], [121.5, 25.1], [121.5, 25.0]]],
    },
  }],
};

test("flood lookup reports the official depth at a point and stays an area potential", () => {
  const hit = floodAt(geo, 121.55, 25.05);
  assert.deepEqual(hit.hits, ["0.5-1"]);
  assert.match(floodSummary(hit), /區域潛勢/);
  assert.match(floodSummary(hit), /不是這一戶/);
  const miss = floodAt(geo, 120.1, 23.1);
  assert.deepEqual(miss.hits, []);
  assert.match(floodSummary(miss), /不代表這裡不會淹/);
  assert.match(floodSummary({ loaded: false, hits: [] }), /還沒有/);
  assert.equal(floodShelters([{ hazards: "水災,震災" }, { hazards: "震災" }]).length, 1);
});
