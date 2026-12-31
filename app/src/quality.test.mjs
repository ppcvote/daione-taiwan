import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scanGuides } from "../../pipeline/scan_guides.mjs";
import { lintFiles } from "../../pipeline/lint_terms.mjs";
import { reviewLabel } from "./review.js";

const SRC = dirname(fileURLToPath(import.meta.url));

test("guide cards keep citations and avoid vague filler notes", () => {
  assert.deepEqual(scanGuides(), []);
});

test("UI copy and translation files avoid listed Mainland terms", () => {
  const files = readdirSync(SRC)
    .filter((name) => /\.(js|jsx|json)$/.test(name) && name !== "cards.js" && name !== "guides.js")
    .map((name) => join(SRC, name));
  files.push(join(SRC, "i18n/zh-TW.json"));
  assert.deepEqual(lintFiles(files), []);
});

test("guide cards show an unreviewed status until a professional review is recorded", () => {
  assert.equal(reviewLabel("card-airraid"), "未審閱");
  assert.equal(reviewLabel("airraid"), "未審閱");
});
