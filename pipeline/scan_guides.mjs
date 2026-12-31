#!/usr/bin/env node
/** Flag guide text that has no citation, or notes that use vague filler. */
import { ALERT_CARDS, QUICK_CARDS } from "../app/src/cards.js";
import { GUIDES } from "../app/src/guides.js";

const FILLER = ["等等再說", "相關單位", "適當處理", "自行注意", "視情況處理", "注意一下", "儘快處理"];

function cited(row) {
  return Boolean(row?.source && (row.page || row.url));
}

export function scanGuides() {
  const findings = [];
  for (const card of QUICK_CARDS) {
    card.steps.forEach((step, index) => {
      if (!cited(step) || !step.text) {
        findings.push({ id: card.id, kind: "missing-citation", detail: `步驟 ${index + 1}` });
      }
    });
    if (card.note && FILLER.some((word) => card.note.includes(word))) {
      findings.push({ id: card.id, kind: "vague-filler", detail: card.note });
    }
  }
  for (const card of ALERT_CARDS) {
    card.sections.forEach((sec) => {
      if (!cited(sec) || !sec.quote) {
        findings.push({ id: card.id, kind: "missing-citation", detail: sec.heading });
      }
    });
  }
  for (const guide of GUIDES) {
    guide.sections.forEach((sec) => {
      if (!cited(sec) || !sec.quote) {
        findings.push({ id: guide.id, kind: "missing-citation", detail: sec.heading });
      }
      if (sec.note && FILLER.some((word) => sec.note.includes(word))) {
        findings.push({ id: guide.id, kind: "vague-filler", detail: sec.note });
      }
    });
  }
  return findings;
}

const isMain = process.argv[1] && process.argv[1].endsWith("scan_guides.mjs");
if (isMain) {
  const findings = scanGuides();
  if (!findings.length) {
    console.log("指引掃描通過：步驟都有出處，說明沒有列出的空泛用語。");
    process.exit(0);
  }
  for (const item of findings) {
    console.log(`${item.id}  ${item.kind}  ${item.detail}`);
  }
  process.exit(1);
}
