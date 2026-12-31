import assert from "node:assert/strict";
import test from "node:test";
import { QUICK_CARDS, ALERT_CARDS } from "./cards.js";
import { GUIDES } from "./guides.js";
import { plainLines } from "./plain.js";

function compact(text) {
  return String(text || "").replace(/\s+/g, "");
}

test("plain lines only reuse characters from the official quote", () => {
  const quotes = [
    ...QUICK_CARDS.flatMap((card) => card.steps.map((step) => step.text)),
    ...ALERT_CARDS.flatMap((card) => card.sections.map((sec) => sec.quote)),
    ...GUIDES.flatMap((guide) => guide.sections.map((sec) => sec.quote)),
  ];
  assert.ok(quotes.length > 20);
  for (const quote of quotes) {
    const source = compact(quote);
    const lines = plainLines(quote);
    assert.ok(lines.length >= 1);
    assert.equal(compact(lines.join("")), source);
    for (const line of lines) assert.ok(source.includes(compact(line)));
  }
});
