import assert from "node:assert/strict";
import test from "node:test";
import { isIos, packWasEvicted, persistExplanation, refreshReminderDue } from "./storage.js";

test("storage helpers detect eviction, a 30-day reminder, and iOS wording", () => {
  assert.equal(packWasEvicted("1", null), true);
  assert.equal(packWasEvicted("1", { manifest: { version: "1" } }), false);
  assert.equal(packWasEvicted(null, null), false);
  assert.equal(refreshReminderDue("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"), true);
  assert.equal(refreshReminderDue("2026-12-20T00:00:00Z", "2026-12-31T00:00:00Z"), false);
  assert.equal(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), true);
  assert.match(persistExplanation(true), /主畫面/);
  assert.doesNotMatch(persistExplanation(false), /主畫面/);
});
