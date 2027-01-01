import assert from "node:assert/strict";
import test from "node:test";
import { nuclearRouteSummary, routesForVillage, villageAt } from "./nuclear-route.js";

const square = {
  type: "Polygon",
  coordinates: [[[120.7, 21.9], [120.8, 21.9], [120.8, 22.0], [120.7, 22.0], [120.7, 21.9]]],
};

test("a point inside an EPZ village polygon returns that village", () => {
  const geo = {
    features: [{ properties: { county: "屏東縣", town: "恆春鎮", village: "大光里" }, geometry: square }],
  };
  assert.deepEqual(villageAt(geo, 120.75, 21.95), { county: "屏東縣", town: "恆春鎮", village: "大光里" });
  assert.equal(villageAt(geo, 121.5, 25.0), null);
});

test("route rows match the village and do not invent a line", () => {
  const bundle = {
    records: [
      { county: "屏東縣", village: "大光里", route: "大光里－海生館", routeAvailable: true },
      { county: "新北市", village: "磺港里", route: "", routeAvailable: false },
    ],
  };
  const rows = routesForVillage(bundle, { county: "屏東縣", village: "大光里" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].routeAvailable, true);
  assert.match(nuclearRouteSummary({ county: "屏東縣", town: "恆春鎮", village: "大光里" }, rows, true), /文字路徑/);
  assert.match(nuclearRouteSummary(null, [], false), /還沒下載/);
});
