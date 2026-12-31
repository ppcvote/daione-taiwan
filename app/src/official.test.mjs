import assert from "node:assert/strict";
import test from "node:test";
import { coverageReport, extrasFor, officialFor } from "./official-text.js";
import { readFileSync } from "node:fs";

const en = JSON.parse(readFileSync(new URL("./i18n/en.json", import.meta.url), "utf8"));
const zh = JSON.parse(readFileSync(new URL("./i18n/zh-TW.json", import.meta.url), "utf8"));

test("official translations keep a citation and do not invent a Filipino handbook", () => {
  const english = officialFor("en", "card-quake#0");
  assert.match(english.text, /Drop:/);
  assert.equal(english.language, "en");
  assert.ok(english.page && english.url && english.date && english.source);
  assert.equal(officialFor("tl", "card-quake#0"), null);
  assert.equal(officialFor("vi", "card-outage#0"), null);
  assert.ok(extrasFor("vi", "card-quake").length >= 1);
  assert.equal(extrasFor("tl", "card-quake").length, 0);
});

test("coverage counts official passages and leaves Chinese as the full set", () => {
  const report = coverageReport();
  assert.equal(report["zh-TW"].translated, report["zh-TW"].passages);
  assert.ok(report.en.translated > 20);
  assert.ok(report.en.translated < report.en.passages);
  assert.ok(report.th.translated > 0);
  assert.equal(report.tl.translated, 0);
  assert.equal(report.vi.translated, 0);
});

test("English screen labels are marked unreviewed and fall back to Chinese keys", () => {
  assert.match(readFileSync(new URL("./i18n.js", import.meta.url), "utf8"), /未審閱/);
  assert.equal(en["tab.home"], "Home");
  assert.equal(zh["tab.home"], "首頁");
  assert.match(en["quote.fallback"], /official Chinese/);
});
