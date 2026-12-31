import assert from "node:assert/strict";
import test from "node:test";
import { travelLine, walkLine, walkMinutes } from "./walk.js";
import { scenarioById, scenarioSteps } from "./scenarios.js";

test("walking time uses the same pace as the evaluation", () => {
  assert.equal(walkMinutes(80), 1);
  assert.equal(walkMinutes(400), 7);
  assert.equal(walkLine({ meters: 400, dirLabel: "北" }), "走路約 7 分鐘 · 向北");
  assert.equal(travelLine({ meters: 400, dirLabel: "北" }), "走路約 7 分鐘 · 向北");
  assert.match(travelLine({ meters: 2000 }), /腳踏車約/);
  assert.match(travelLine({ meters: 2000 }), /不是路網時間/);
  assert.match(travelLine({ meters: 31000, dirLabel: "西" }), /開車約/);
  assert.match(travelLine({ meters: 150000, dirLabel: "東" }), /直線約 150 公里/);
  assert.doesNotMatch(travelLine({ meters: 150000, dirLabel: "東" }), /開車約/);
});

test("scenario pages keep official cited steps", () => {
  const air = scenarioById("air");
  assert.equal(air.title, "空襲警報");
  const steps = scenarioSteps("air");
  assert.ok(steps.length >= 3 && steps.length <= 5);
  assert.ok(steps.every((step) => step.source && step.page && step.text));
  assert.equal(scenarioById("rumor").layers.length, 0);
});
