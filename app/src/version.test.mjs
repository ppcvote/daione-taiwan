import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { APP_VERSION, isOlderVersion, updateDecision } from "./version.js";

test("published version.json matches the shell version", () => {
  const published = JSON.parse(readFileSync(new URL("../public/version.json", import.meta.url), "utf8"));
  assert.equal(published.version, APP_VERSION);
});

test("older shell versions are detected", () => {
  assert.equal(isOlderVersion("2026.12.31-9", "2026.12.31-10"), true);
  assert.equal(isOlderVersion("2026.12.31-10", "2026.12.31-10"), false);
  assert.equal(isOlderVersion("2026.12.31-10", "2026.12.31-9"), false);
});

test("a newer server version forces one update attempt", () => {
  assert.equal(updateDecision({
    localVersion: "2026.12.31-9",
    remoteVersion: "2026.12.31-10",
    attemptedVersion: null,
  }), "update");
  assert.equal(updateDecision({
    localVersion: "2026.12.31-9",
    remoteVersion: "2026.12.31-10",
    attemptedVersion: "2026.12.31-10",
  }), "blocked");
  assert.equal(updateDecision({
    localVersion: "2026.12.31-10",
    remoteVersion: "2026.12.31-10",
    attemptedVersion: null,
  }), "current");
});
