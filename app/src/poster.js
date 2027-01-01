import qrcode from "qrcode-generator";
import { formatDistance, nearest } from "./geo.js";

export const EMERGENCY_NUMBERS = [
  {
    number: "110",
    label: "報案或需要警察協助",
    source: "內政部警政署",
    url: "https://www.npa.gov.tw/ch/app/artwebsite/view?id=1048&module=artwebsite&serno=e3ad2889-4dee-41cf-aef8-9b9d26dc6950",
  },
  {
    number: "119",
    label: "火災、緊急救護",
    source: "內政部消防署",
    url: "https://www.nfa.gov.tw/cht/index.php?code=list&ids=66",
  },
  {
    number: "112",
    label: "手機收訊不佳時的緊急救難，語音引導後按 0 轉 110、按 9 轉 119",
    source: "內政部消防署",
    url: "https://www.nfa.gov.tw/cht/index.php?code=list&ids=66",
  },
  {
    number: "1999",
    label: "縣市便民專線，不是緊急救難電話",
    source: "全民國防應變手冊第 44 頁",
    url: "https://aode.mnd.gov.tw/Unit/Content/1801?unitId=418",
  },
];

function ringsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates?.[0] || []];
  if (geometry.type === "MultiPolygon") return (geometry.coordinates || []).map((poly) => poly?.[0] || []);
  return [];
}

export function featureCentroid(feature) {
  const rings = ringsOf(feature?.geometry).filter((ring) => ring.length);
  if (!rings.length) return null;
  let best = rings[0];
  for (const ring of rings) if (ring.length > best.length) best = ring;
  let lon = 0;
  let lat = 0;
  const last = best.length > 1 && best[0][0] === best[best.length - 1][0] && best[0][1] === best[best.length - 1][1]
    ? best.length - 1
    : best.length;
  for (let i = 0; i < last; i += 1) {
    lon += best[i][0];
    lat += best[i][1];
  }
  return { lon: lon / last, lat: lat / last };
}

export function villageIndex(geojson) {
  const counties = [];
  const towns = {};
  const villages = {};
  for (const feature of geojson?.features || []) {
    const county = feature.properties?.COUNTYNAME;
    const town = feature.properties?.TOWNNAME;
    const village = feature.properties?.VILLNAME;
    if (!county || !town || !village) continue;
    if (!counties.includes(county)) counties.push(county);
    towns[county] ||= [];
    if (!towns[county].includes(town)) towns[county].push(town);
    const key = county + "\t" + town;
    villages[key] ||= [];
    villages[key].push({ name: village, feature });
  }
  counties.sort((a, b) => a.localeCompare(b, "zh-Hant"));
  for (const county of counties) towns[county].sort((a, b) => a.localeCompare(b, "zh-Hant"));
  return { counties, towns, villages };
}

export function posterGroups(bundle, point) {
  if (!point) return [];
  const limits = { airraid: 5, shelters: 5, aed: 3, hospitals: 2 };
  const labels = {
    airraid: "最近防空避難",
    shelters: "最近避難收容處所",
    aed: "最近 AED",
    hospitals: "最近急救責任醫院",
  };
  return Object.keys(limits).map((key) => ({
    key,
    label: labels[key],
    items: nearest(bundle?.[key + ".json"]?.records || [], point.lat, point.lon, limits[key]),
  }));
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function qrSvg(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true });
}

export function posterHtml({ title, pointLabel, groups, generatedAt, appUrl, paper = "A4" }) {
  const size = paper === "A3" ? "A3" : "A4";
  const blocks = (groups || []).map((group) => {
    const rows = group.items.length
      ? group.items.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><br>${escapeHtml(item.address || "地址未載明")}<br>${escapeHtml(formatDistance(item.meters))}</li>`).join("")
      : "<li>這份官方清冊目前沒有可標示距離的點。</li>";
    return `<section><h2>${escapeHtml(group.label)}</h2><ol>${rows}</ol></section>`;
  }).join("");
  const phones = EMERGENCY_NUMBERS.map((item) => (
    `<li><strong>${escapeHtml(item.number)}</strong> ${escapeHtml(item.label)}<br><span>${escapeHtml(item.source)}</span></li>`
  )).join("");
  return `<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: ${size}; margin: 12mm; }
  body { margin: 0; color: #111; background: #fff; font-family: "Songti TC", "PMingLiU", serif; font-size: ${size === "A3" ? "18pt" : "14pt"}; line-height: 1.35; }
  h1 { font-size: ${size === "A3" ? "28pt" : "22pt"}; margin: 0 0 6px; }
  h2 { font-size: ${size === "A3" ? "18pt" : "15pt"}; margin: 10px 0 4px; border-bottom: 2px solid #111; }
  ol, ul { margin: 0; padding-left: 1.2em; }
  li { margin: 0 0 6px; }
  .note, .source { font-size: ${size === "A3" ? "13pt" : "11pt"}; }
  .qr { width: ${size === "A3" ? "42mm" : "32mm"}; }
  .qr svg { width: 100%; height: auto; }
</style></head><body>
  <h1>${escapeHtml(title)}</h1>
  <p>距離從${escapeHtml(pointLabel)}起算，是直線距離。請走道路，並看現場標示。</p>
  ${blocks}
  <section><h2>緊急電話</h2><ul>${phones}</ul>
  <p class="note">收訊良好時先打 110 或 119。112 的說明見內政部消防署。</p></section>
  <section><h2>打開 DaiOne</h2><div class="qr">${qrSvg(appUrl)}</div><p>${escapeHtml(appUrl)}</p></section>
  <p class="source">資料日期：${escapeHtml(generatedAt || "未載明")}。點位來自官方開放資料，距離為直線估算。這張海報不能取代官方警報與現場指示。</p>
</body></html>`;
}
