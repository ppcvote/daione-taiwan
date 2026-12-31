import test from "node:test";
import assert from "node:assert/strict";
import { decodePack } from "./pack.js";

test("delta coordinates round-trip to the original points", () => {
  const payload = {
    v: 1,
    enc: "col-delta-1e6",
    count: 3,
    x: [121509074, 1000, null],
    y: [25060459, -20, null],
    id: ["a", "b", "c"],
    n: ["甲", "乙", "丙"],
    c: ["臺北市", "臺北市", "臺北市"],
  };
  const decoded = decodePack(payload);
  assert.equal(decoded.records.length, 3);
  assert.equal(decoded.records[0].x, 121.509074);
  assert.equal(decoded.records[1].x, 121.510074);
  assert.equal(decoded.records[1].y, 25.060439);
  assert.equal(decoded.records[2].x, null);
  assert.equal(decoded.records[0].n, "甲");
});
