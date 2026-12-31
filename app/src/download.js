import { fetchDataFile } from "./paths.js";
import { decodePackBytes } from "./pack.js";

export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function constrainedNetwork() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!connection) return false;
  if (connection.saveData) return true;
  if (connection.metered === true) return true;
  return connection.effectiveType === "slow-2g" || connection.effectiveType === "2g";
}

export function packEntry(manifest, path) {
  return (manifest?.packFiles || []).find((item) => item.path === path) || null;
}

export function optionalPackPath(manifest, logical) {
  return (manifest?.tiers?.optional?.files || []).find((path) => packEntry(manifest, path)?.logical === logical) || "";
}

async function fetchPackBytes(root, path, reload) {
  if (!reload) {
    const res = await fetchDataFile(root, path);
    if (!res.ok) throw new Error("下載失敗：" + path);
    return res.arrayBuffer();
  }
  const res = await fetch(root + path, { cache: "reload" });
  if (!res.ok) throw new Error("下載失敗：" + path);
  return res.arrayBuffer();
}

export async function fetchVerifiedPack(root, path, manifest, cache) {
  const expected = packEntry(manifest, path);
  const cached = await cache.match(root + path);
  if (cached) {
    const buf = await cached.arrayBuffer();
    if (!expected || (await sha256Hex(buf)) === expected.sha256) return buf;
    await cache.delete(root + path);
  }
  let buf = await fetchPackBytes(root, path, false);
  if (expected && (await sha256Hex(buf)) !== expected.sha256) {
    await cache.delete(root + path);
    buf = await fetchPackBytes(root, path, true);
  }
  if (expected && (await sha256Hex(buf)) !== expected.sha256) throw new Error("雜湊不符：" + path);
  await cache.put(root + path, new Response(buf, { headers: { "Content-Type": "application/gzip" } }));
  return buf;
}

export async function loadLogical(root, path, manifest, cache) {
  const buf = await fetchVerifiedPack(root, path, manifest, cache);
  return decodePackBytes(path, buf);
}

export function firstPackPaths(manifest, county, fallback) {
  const tiers = manifest?.tiers?.first;
  if (!tiers) return [];
  if (fallback || !county || !tiers.counties?.[county]) {
    return [tiers.boundary, tiers.fallback.files.airraid, tiers.fallback.files.shelters];
  }
  const files = tiers.counties[county].files;
  return [tiers.boundary, files.airraid, files.shelters, files.aed];
}

export function bundleHasCore(bundle) {
  return !!(bundle?.["fire.json"] || bundle?.["hospitals.json"] || bundle?.["handbook-pages.json"] || bundle?.["boundary-town.geojson"]);
}

export function corePathForLogical(manifest, logical) {
  return (manifest?.tiers?.core?.files || []).find((path) => packEntry(manifest, path)?.logical === logical) || "";
}

export function firstPackBytes(manifest, county, fallback = false) {
  return firstPackPaths(manifest, county, fallback).reduce((sum, path) => sum + (packEntry(manifest, path)?.bytes || 0), 0);
}

export function formatPackSize(bytes) {
  const n = Number(bytes) || 0;
  const kb = n / 1024;
  const kbText = kb >= 100 ? kb.toFixed(0) : kb.toFixed(1);
  return `${n.toLocaleString("zh-TW")} 位元組（約 ${kbText} KB）`;
}
