import assert from "node:assert/strict";
import test from "node:test";
import { walkLine, walkMinutes } from "./walk.js";
import { scenarioById, scenarioSteps } from "./scenarios.js";

test("walking time uses the same pace as the evaluation", () => {
  assert.equal(walkMinutes(80), 1);
  assert.equal(walkMinutes(400), 7);
  assert.equal(walkLine({ meters: 400, dirLabel: "北" }), "走路約 7 分鐘 · 向北");
});

test("scenario pages keep official cited steps", () => {
  const air = scenarioById("air");
  assert.equal(air.title, "空襲警報");
  const steps = scenarioSteps("air");
  assert.ok(steps.length >= 3 && steps.length <= 5);
  assert.ok(steps.every((step) => step.source && step.page && step.text));
  assert.equal(scenarioById("rumor").layers.length, 0);
});
