import assert from "node:assert/strict";
import test from "node:test";
import { beyondWalking, scenarioPlaces } from "./places.js";

const here = { lat: 23.63, lon: 120.13 };

test("air-raid page keeps the nearest official air-raid point when shelters are closer", () => {
  const data = {
    "airraid.json": {
      records: [{ id: "air-far", name: "遠方防空避難", lat: 23.90, lon: 120.13 }],
    },
    "shelters.json": {
      records: [
        { id: "s1", name: "近收容一", lat: 23.64, lon: 120.13 },
        { id: "s2", name: "近收容二", lat: 23.645, lon: 120.13 },
        { id: "s3", name: "近收容三", lat: 23.65, lon: 120.13 },
        { id: "s4", name: "近收容四", lat: 23.655, lon: 120.13 },
      ],
    },
  };
  const places = scenarioPlaces({ id: "air", layers: ["airraid", "shelters"] }, data, here, 4);
  assert.equal(places.some((item) => item.id === "air-far" && item.type === "airraid"), true);
  assert.equal(places.length, 4);
  assert.equal(beyondWalking(places), true);
});

test("outage page keeps the nearest mapped water point", () => {
  const data = {
    "water.json": {
      records: [{ id: "w1", name: "遠方供水站", lat: 25.01, lon: 121.54 }],
    },
    "shelters.json": {
      records: [
        { id: "s1", name: "近收容一", lat: 23.64, lon: 120.13 },
        { id: "s2", name: "近收容二", lat: 23.645, lon: 120.13 },
        { id: "s3", name: "近收容三", lat: 23.65, lon: 120.13 },
        { id: "s4", name: "近收容四", lat: 23.655, lon: 120.13 },
      ],
    },
  };
  const places = scenarioPlaces({ id: "outage", layers: ["water", "shelters"] }, data, here, 4);
  assert.equal(places[places.length - 1].id, "w1");
  assert.equal(places.some((item) => item.type === "water"), true);
});
