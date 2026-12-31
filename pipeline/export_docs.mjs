#!/usr/bin/env node
/** Write Markdown versions of guide cards and a short data note for people and models. */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALERT_CARDS, QUICK_CARDS } from "../app/src/cards.js";
import { GUIDES, KIT_ITEMS } from "../app/src/guides.js";
import { reviewLabel } from "../app/src/review.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUTS = [join(ROOT, "docs/guides"), join(ROOT, "app/public/guides")];

function cite(row) {
  const page = row.page ? `，${row.page}` : "";
  const url = row.url ? ` ${row.url}` : "";
  return `${row.source || "未列出處"}${page}${url}`;
}

function cardMarkdown(card) {
  const lines = [
    `# ${card.title}`,
    "",
    `審閱狀態：${reviewLabel(card.id)}`,
    "",
    "以下步驟保留官方原文與出處。翻譯時意思要維持原樣，出處不可刪。",
    "",
  ];
  for (const [index, step] of (card.steps || []).entries()) {
    lines.push(`${index + 1}. ${step.text}`);
    lines.push(`   - 出處：${cite(step)}`);
  }
  for (const sec of card.sections || []) {
    lines.push(`## ${sec.heading}`);
    lines.push("");
    lines.push(sec.quote);
    lines.push("");
    lines.push(`出處：${cite(sec)}`);
    lines.push("");
  }
  if (card.note) {
    lines.push("");
    lines.push(`說明：${card.note}`);
  }
  lines.push("");
  return lines.join("\n");
}

function guideMarkdown(guide) {
  const lines = [
    `# ${guide.title}`,
    "",
    `審閱狀態：${reviewLabel(guide.id)}`,
    "",
    "以下為官方手冊摘錄。翻譯時意思要維持原樣，出處不可刪。",
    "",
  ];
  for (const sec of guide.sections) {
    lines.push(`## ${sec.heading}`);
    lines.push("");
    lines.push(sec.quote);
    lines.push("");
    lines.push(`出處：${cite(sec)}`);
    if (sec.note) lines.push(`說明：${sec.note}`);
    lines.push("");
  }
  return lines.join("\n");
}

const index = ["# DaiOne 指引卡 Markdown", "", "這些檔由 `pipeline/export_docs.mjs` 從程式裡的官方摘錄產生。", ""];

for (const dir of OUTS) mkdirSync(dir, { recursive: true });

for (const card of [...QUICK_CARDS, ...ALERT_CARDS]) {
  const name = `${card.id}.md`;
  const body = cardMarkdown(card);
  for (const dir of OUTS) writeFileSync(join(dir, name), body);
  index.push(`- [${card.title}](${card.id}.md)`);
}
for (const guide of GUIDES) {
  const name = `${guide.id}.md`;
  const body = guideMarkdown(guide);
  for (const dir of OUTS) writeFileSync(join(dir, name), body);
  index.push(`- [${guide.title}](${guide.id}.md)`);
}

const kit = [
  "# 避難包清單",
  "",
  "項目文字取自官方手冊，頁碼附在各項後面。",
  "",
  ...KIT_ITEMS.map((item) => `- ${item.label}（${item.source}，頁 ${item.page}）`),
  "",
].join("\n");

const dataDoc = `# DaiOne 資料說明

DaiOne 的離線資料由 \`pipeline/build.py\` 從官方來源重建。建好的資料包不放進 Git。

## 會用到的官方資料

- 避難收容處所、防空避難、AED、消防、警察、急救責任醫院
- 核安集結點、核安收容處所、核安計畫區村里
- 車站、地標、配售站、供水站
- 行政區界、土石流、大規模崩塌、淹水潛勢
- 選用：活動斷層地質敏感區、中油加油站、淹水 650 毫米

來源機關、資料集編號、取得時間與授權寫在建置後的 \`manifest.json\` 與 \`sources.json\`。授權說明見 [LICENSE-DATA.md](../../LICENSE-DATA.md)。

## 使用限制

- 這不是官方警報
- 沒有官方座標的點只供搜尋，不補點
- 雲林縣與嘉義縣防空清冊目前仍是已知缺口
- 淹水潛勢不得作為土地使用管制依據
- 不收錄軍事部署與敏感設施，見 RED-LINES.md

島形圖記由本庫的縣市界資料簡化產生，見 \`docs/brand/taiwan-silhouette.geojson\`。
`;

for (const dir of OUTS) {
  writeFileSync(join(dir, "index.md"), index.join("\n") + "\n");
  writeFileSync(join(dir, "kit.md"), kit);
}
writeFileSync(join(ROOT, "docs/DATA.md"), dataDoc);
writeFileSync(join(ROOT, "app/public/DATA.md"), dataDoc.replace("../../LICENSE-DATA.md", "https://github.com/ppcvote/daione-taiwan/blob/main/LICENSE-DATA.md"));
console.log("exported guide markdown");
