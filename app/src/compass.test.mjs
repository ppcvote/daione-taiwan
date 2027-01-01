import assert from "node:assert/strict";
import test from "node:test";
import { guideFix, headingFromOrientation, relativeTurn, walkSentence } from "./compass.js";

test("arrow turn is destination bearing minus phone heading", () => {
  assert.equal(relativeTurn(90, 0), 90);
  assert.equal(relativeTurn(10, 350), 20);
  assert.equal(relativeTurn(0, 90), 270);
});

test("iPhone compass heading is used directly", () => {
  assert.equal(headingFromOrientation({ webkitCompassHeading: 45 }), 45);
  assert.equal(headingFromOrientation({ absolute: true, alpha: 90 }), 270);
  assert.equal(headingFromOrientation({ alpha: 90 }), null);
});

test("cardinal sentence uses official-style distance text", () => {
  assert.equal(walkSentence("東北", 350), "往東北方走 350 公尺");
  const fix = guideFix({ lat: 25, lon: 121 }, { lat: 25.01, lon: 121 });
  assert.equal(fix.dirLabel, "北");
  assert.match(fix.sentence, /^往北方走 /);
});
