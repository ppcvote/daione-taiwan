import { buildIndex, searchIndex, searchNote } from "./search.js";

let mini = null;

self.onmessage = (event) => {
  const msg = event.data || {};
  if (msg.type === "build") {
    mini = buildIndex(msg.docs || []);
    self.postMessage({ type: "ready" });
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
