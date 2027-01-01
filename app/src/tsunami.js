import { nearest } from "./geo.js";

export function tsunamiShelters(records) {
  return (records || []).filter((record) => String(record.hazards || record.hz || "").includes("海嘯"));
}

export function tsunamiZoneSummary({ here, zoneLoaded } = {}) {
  if (!here) return "先定位或選一個位置，才能對照海嘯資料。";
  if (!zoneLoaded) {
    return "這次沒有取得可離線使用的官方海嘯溢淹潛勢範圍檔。因此不能判斷這個位置是否在海嘯潛勢區內。沒有這個判斷，不代表這裡安全。請看地方政府海嘯避難圖，並聽中央氣象署與村里通知。";
  }
  return "官方海嘯潛勢圖已載入。";
}

export function nearestTsunamiShelters(data, here, limit = 4) {
  const optional = data?.["tsunami-shelters.json"]?.records;
  const records = optional?.length ? optional : tsunamiShelters(data?.["shelters.json"]?.records);
  if (!here) return [];
  return nearest(records, here.lat, here.lon, limit);
}
