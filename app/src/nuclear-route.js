import { geometryContains } from "./geo.js";

export function villageAt(geo, lon, lat) {
  for (const feat of geo?.features || []) {
    if (!geometryContains(feat.geometry, lon, lat)) continue;
    const props = feat.properties || {};
    return {
      county: props.county || props.COUNTYNAME || "",
      town: props.town || props.TOWNNAME || "",
      village: props.village || props.VILLAGENAM || props.VILLNAME || "",
    };
  }
  return null;
}

export function routesForVillage(bundle, place) {
  const records = bundle?.records || [];
  if (!place?.village) return [];
  return records.filter((row) => row.village === place.village && (!place.county || row.county === place.county));
}

export function nuclearRouteSummary(place, rows, loaded) {
  if (!loaded) return "核安疏散資料還沒下載。這是選用資料，下載後才能對照這一里的官方集結點與路線文字。";
  if (!place) return "這個位置沒有落在這次套疊的核安計畫區村里裡。沒有落在範圍內，不代表事故時不用聽指示。";
  if (!rows.length) return `${place.county}${place.town}${place.village}落在這次套疊的核安計畫區村里裡，但這次使用的核安會簡表沒有這一里的集結點文字。請看地方政府與核安會公告。`;
  return `${place.county}${place.town}${place.village}的官方疏散資料如下。路線若有，是計畫裡的文字路徑，不是地圖上的測繪線。`;
}
