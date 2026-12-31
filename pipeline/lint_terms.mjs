#!/usr/bin/env node
/** Flag Mainland-China wording in DaiOne UI copy and translation files. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TABLE = JSON.parse(readFileSync(join(ROOT, "pipeline/terms-zh-tw.json"), "utf8"));
const ROOTS = [
  join(ROOT, "app/src"),
  join(ROOT, "app/src/i18n"),
];
const SKIP = new Set(["search-fixture.json"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (/\.(js|jsx|json|css|html|md)$/.test(name) && !SKIP.has(name) && name !== "cards.js" && name !== "guides.js") out.push(path);
  }
  return out;
}

export function findTermHits(text, file = "") {
  const hits = [];
  for (const term of TABLE.terms) {
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(term.avoid, from);
      if (at < 0) break;
      const line = text.slice(0, at).split("\n").length;
      hits.push({ file, line, avoid: term.avoid, suggest: term.suggest, ref: term.ref });
      from = at + term.avoid.length;
    }
  }
  return hits;
}

export function lintFiles(files) {
  return files.flatMap((file) => findTermHits(readFileSync(file, "utf8"), relative(ROOT, file)));
}

const isMain = process.argv[1] && process.argv[1].endsWith("lint_terms.mjs");
if (isMain) {
  const files = ROOTS.flatMap((dir) => walk(dir));
  const hits = lintFiles(files);
  if (!hits.length) {
    console.log("用語檢查通過：沒有列出的大陸用語。");
    process.exit(0);
  }
  for (const hit of hits) {
    console.log(`${hit.file}:${hit.line}  「${hit.avoid}」請改用「${hit.suggest}」`);
  }
  process.exit(1);
}
