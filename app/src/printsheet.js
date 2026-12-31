import { ALERT_CARDS } from "./cards.js";
import { nearest } from "./geo.js";

const GROUPS = [
  ["shelters", "避難收容處所"],
  ["airraid", "防空避難"],
  ["aed", "AED"],
  ["hospitals", "急救責任醫院"],
];

export function nearbyForSheet(bundle, here, limit = 5) {
  if (!here || !bundle) return [];
  return GROUPS.map(([key, label]) => ({
    key,
    label,
    items: nearest(bundle[key + ".json"]?.records || [], here.lat, here.lon, limit),
  }));
}

export function alertLines() {
  const card = ALERT_CARDS.find((item) => item.id === "alert-signals") || ALERT_CARDS[0];
  return (card?.sections || []).slice(0, 4).map((section) => ({
    heading: section.heading,
    quote: section.quote,
    source: `${section.source}${section.page ? " " + section.page : ""}`,
  }));
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function sheetHtml({ here, groups, family, generatedAt, version }) {
  const place = here?.label || "尚未設定位置";
  const blocks = (groups || []).map((group) => {
    const rows = group.items.length
      ? group.items.map((item) => `<li><strong>${escapeHtml(item.name)}</strong>　${escapeHtml(item.address || "地址未載明")}　${escapeHtml(item.meters != null ? Math.round(item.meters) + " 公尺" : "")}</li>`).join("")
      : "<li>這個位置附近沒有已定位的資料。</li>";
    return `<h2>${escapeHtml(group.label)}</h2><ol>${rows}</ol>`;
  }).join("");
  const alerts = alertLines().map((item) => `<li><strong>${escapeHtml(item.heading)}</strong>：${escapeHtml(item.quote)} <span>（${escapeHtml(item.source)}）</span></li>`).join("");
  const familyRows = [
    ["家人", family?.members],
    ["特別需要", [family?.needs, family?.meds, family?.mobility, family?.infants, family?.pets].filter(Boolean).join("；")],
    ["會合地點一", family?.meet1],
    ["會合地點二", family?.meet2],
    ["會合地點三", family?.meet3],
    ["外縣市聯絡人", family?.outOfArea || family?.contacts],
    ["電話", family?.phones || family?.contacts],
    ["備註", family?.notes],
  ].map(([label, value]) => `<tr><th>${label}</th><td>${escapeHtml(value || "未填")}</td></tr>`).join("");
  return `<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>防災一頁紙</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: "PingFang TC", "Noto Sans TC", sans-serif; color: #111; font-size: 10px; line-height: 1.28; }
  h1 { font-size: 16px; margin: 0 0 3px; }
  h2 { font-size: 12px; margin: 6px 0 2px; }
  ol, ul { margin: 0; padding-left: 1.2rem; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #444; text-align: left; padding: 2px 4px; vertical-align: top; }
  th { width: 5.5rem; }
  .note { margin-top: 6px; }
</style></head><body>
  <h1>防災一頁紙</h1>
  <p>位置：${escapeHtml(place)}。資料版本 ${escapeHtml(version || "未下載")}。產出時間 ${escapeHtml(generatedAt)}。本頁在這支手機產生，不能取代官方警報與現場引導。</p>
  ${blocks}
  <h2>家庭緊急卡</h2>
  <table>${familyRows}</table>
  <h2>警報怎麼分辨</h2>
  <ul>${alerts}</ul>
  <p class="note">配售站與供水站開設以地方政府、村里辦公室與自來水事業單位公告為準。沒有官方座標的地點不會出現在距離排序裡。</p>
</body></html>`;
}

export function openPrintSheet(html) {
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "防災一頁紙列印");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 1500);
}
