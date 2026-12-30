import { buildIndex, searchIndex } from "./search.js";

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
      results: mini ? searchIndex(mini, msg.query || "") : [],
    });
  }
};
