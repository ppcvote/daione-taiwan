const DATA_ROOTS = ["/data/", "/__cursor/assets/data/"];
const HANDBOOK_ROOTS = ["/handbooks/", "/__cursor/assets/handbooks/"];

async function firstOk(roots, file) {
  for (const root of roots) {
    try {
      const res = await fetch(root + file);
      if (res.ok) return { root, res };
    } catch {
      // Try the next published location.
    }
  }
  return null;
}

export async function detectDataRoot() {
  const hit = await firstOk(DATA_ROOTS, "manifest.json");
  return hit?.root || DATA_ROOTS[0];
}

export async function detectHandbookRoot() {
  const file = "quanmin-guofang-yingbian-shouce.pdf";
  if (typeof caches !== "undefined") {
    for (const root of HANDBOOK_ROOTS) {
      const hit = await caches.match(root + file);
      if (hit) return root;
    }
  }
  for (const root of HANDBOOK_ROOTS) {
    try {
      const res = await fetch(root + file, { method: "HEAD" });
      if (res.ok) return root;
    } catch {
      // Try the next published location.
    }
  }
  return HANDBOOK_ROOTS[0];
}

export async function fetchDataFile(root, file) {
  const res = await fetch(root + file);
  if (res.ok) return res;
  for (const alt of DATA_ROOTS) {
    if (alt === root) continue;
    const retry = await fetch(alt + file);
    if (retry.ok) return retry;
  }
  return res;
}

export async function fetchHandbookFile(root, file) {
  const res = await fetch(root + file);
  if (res.ok) return res;
  for (const alt of HANDBOOK_ROOTS) {
    if (alt === root) continue;
    const retry = await fetch(alt + file);
    if (retry.ok) return retry;
  }
  return res;
}
