import { buildIndex, loadSerializedIndex, searchIndex, searchNote } from "./search.js";

let mini = null;

async function gunzip(buffer) {
  if (typeof DecompressionStream === "function") {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  throw new Error("gzip unavailable");
}

async function loadIndex(urls) {
  for (const url of urls || []) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      const json = url.endsWith(".gz") || url.endsWith(".pgz") ? await gunzip(buf) : new TextDecoder().decode(buf);
      mini = loadSerializedIndex(json);
      return true;
    } catch {
      // Try the next published location.
    }
  }
  return false;
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  if (msg.type === "load") {
    const ok = await loadIndex(msg.urls);
    if (ok) {
      self.postMessage({ type: "ready", source: "serialized" });
      return;
    }
    if (msg.docs) {
      mini = buildIndex(msg.docs);
      self.postMessage({ type: "ready", source: "built" });
      return;
    }
    self.postMessage({ type: "missing" });
    return;
  }
  if (msg.type === "build") {
    mini = buildIndex(msg.docs || []);
    self.postMessage({ type: "ready", source: "built" });
    return;
  }
  if (msg.type === "search") {
    self.postMessage({
      type: "results",
      token: msg.token,
      note: searchNote(msg.query || ""),
      results: mini ? searchIndex(mini, msg.query || "", 40, { layer: msg.layer || "" }) : [],
    });
  }
};
