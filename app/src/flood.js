import { geometryContains } from "./geo.js";

const DEPTH_ORDER = ["0-0.3", "0.3-0.5", "0.5-1", "0.5-1.0", "1-2", "1.0-2.0", "2-3", "2.0-3.0", ">3", ">3.0"];

export function depthLabel(depth) {
  const value = String(depth ?? "").trim();
  if (!value) return "官方圖層有標示範圍，但這筆沒有深度";
  if (/^\d+(\.\d+)?$/.test(value)) return `官方深度標示 ${value}`;
  return `官方深度 ${value} 公尺`;
}

export function floodShelters(records) {
  return (records || []).filter((record) => String(record.hazards || record.hz || "").includes("水災"));
}

export function floodAt(geo, lon, lat) {
  if (!geo?.features || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return { loaded: false, hits: [] };
  }
  const hits = [];
  for (const feature of geo.features) {
    if (!geometryContains(feature.geometry, lon, lat)) continue;
    const depth = String(feature.properties?.depth ?? "").trim();
    if (!hits.includes(depth)) hits.push(depth);
  }
  hits.sort((a, b) => DEPTH_ORDER.indexOf(a) - DEPTH_ORDER.indexOf(b));
  return { loaded: true, hits };
}

export function floodSummary(result) {
  if (!result?.loaded) return "還沒有這張官方淹水潛勢圖。連線時可以再取得。";
  if (!result.hits.length) {
    return "這個位置沒有落在官方 24 小時 350 毫米淹水潛勢圖的標示範圍內。沒有標示，不代表這裡不會淹。";
  }
  const labels = result.hits.map((depth) => depthLabel(depth)).join("、");
  return `官方淹水潛勢圖在這個位置的標示是：${labels}。這是區域潛勢，不是這一戶會不會淹的預報。`;
}
