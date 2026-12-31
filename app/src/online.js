/** Online-first visit rules. Guides and the kit list ship with the app shell. */

export const OFFLINE_BASELINE =
  "現在沒有網路，這支手機也還沒有縣市離線包。指引和避難包清單仍可使用。附近地點要等恢復連線，或先下載離線包。";

export function offlineStatus({ online, packReady }) {
  if (packReady) return "已可離線";
  if (!online) return "尚未離線";
  return "線上模式，尚未離線";
}

export function shouldOfferCountyPack({ visits, nearbyOk, packReady, dismissed }) {
  if (dismissed) return false;
  if (nearbyOk) return true;
  return !packReady && visits >= 2;
}

export function countVisit(storage, session) {
  if (session?.getItem("daione-visit-counted") === "1") {
    return Number(storage.getItem("daione-visits") || "0") || 0;
  }
  const next = (Number(storage.getItem("daione-visits") || "0") || 0) + 1;
  storage.setItem("daione-visits", String(next));
  session?.setItem("daione-visit-counted", "1");
  return next;
}
