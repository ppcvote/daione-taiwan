import assert from "node:assert/strict";
import test from "node:test";
import { nearestTsunamiShelters, tsunamiShelters, tsunamiZoneSummary } from "./tsunami.js";

test("tsunami zone answer stays honest when the official polygon file is missing", () => {
  const text = tsunamiZoneSummary({ here: { lat: 25.03, lon: 121.56 }, zoneLoaded: false });
  assert.match(text, /不能判斷這個位置是否在海嘯潛勢區內/);
  assert.match(text, /不代表這裡安全/);
  assert.doesNotMatch(text, /不在海嘯潛勢區/);
});

test("tsunami shelters are the official shelter rows whose hazard list includes 海嘯", () => {
  const rows = tsunamiShelters([
    { id: "a", hazards: "水災、海嘯", name: "海邊收容" },
    { id: "b", hz: "地震", name: "一般收容" },
  ]);
  assert.deepEqual(rows.map((row) => row.id), ["a"]);
});

test("nearest tsunami shelters fall back to the shelter list when the optional file is absent", () => {
  const data = {
    "shelters.json": {
      records: [
        { id: "near", name: "近處", hazards: "海嘯", lat: 25.034, lon: 121.565 },
        { id: "far", name: "遠處", hazards: "地震", lat: 25.04, lon: 121.57 },
      ],
    },
  };
  const hits = nearestTsunamiShelters(data, { lat: 25.033, lon: 121.565 }, 2);
  assert.equal(hits[0].id, "near");
  assert.equal(hits.length, 1);
});
