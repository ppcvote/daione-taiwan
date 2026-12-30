import MiniSearch from "minisearch";
import { SYNONYMS } from "./guides.js";

const CJK = /[\u3400-\u9fff]/;

export function tokenize(text) {
  const input = String(text || "").toLowerCase();
  const tokens = [];
  let cjk = [];
  let latin = "";
  const flushCjk = () => {
    if (cjk.length === 1) tokens.push(cjk[0]);
    for (let i = 0; i < cjk.length - 1; i += 1) tokens.push(cjk[i] + cjk[i + 1]);
    cjk = [];
  };
  const flushLatin = () => {
    if (latin) tokens.push(latin);
    latin = "";
  };
  for (const ch of input) {
    if (CJK.test(ch)) {
      flushLatin();
      cjk.push(ch);
    } else if (/[a-z0-9]/.test(ch)) {
      flushCjk();
      latin += ch;
    } else {
      flushCjk();
      flushLatin();
    }
  }
  flushCjk();
  flushLatin();
  return tokens;
}

export function expandQuery(query) {
  let extra = "";
  for (const [key, values] of Object.entries(SYNONYMS)) {
    if (query.includes(key)) extra += " " + values.join(" ");
  }
  return (query + " " + extra).trim();
}

export function buildIndex(docs) {
  const mini = new MiniSearch({
    fields: ["title", "text", "county"],
    storeFields: ["id", "kind", "title", "county", "layer", "lon", "lat", "page", "source"],
    tokenize,
    searchOptions: { tokenize, prefix: true, fuzzy: 0.1, boost: { title: 2 } },
  });
  const seen = new Map();
  const unique = docs.map((doc) => {
    const count = (seen.get(doc.id) || 0) + 1;
    seen.set(doc.id, count);
    return count === 1 ? doc : { ...doc, id: `${doc.id}-${count}` };
  });
  mini.addAll(unique);
  return mini;
}

export function searchIndex(mini, query, limit = 40) {
  if (!mini || !query.trim()) return [];
  return mini.search(expandQuery(query)).slice(0, limit);
}
