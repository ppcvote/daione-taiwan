export const OPEN_KEY = "daione-last-open";
export const REMIND_DAYS = 30;

export function isIos(ua = "") {
  return /iphone|ipad|ipod/i.test(ua);
}

export function packWasEvicted(hadDataFlag, bundle) {
  return hadDataFlag === "1" && !bundle?.manifest;
}

export function daysBetween(earlier, later) {
  const start = Date.parse(earlier);
  const end = Date.parse(later);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return (end - start) / 86400000;
}

export function refreshReminderDue(lastOpen, now = new Date().toISOString(), days = REMIND_DAYS) {
  if (!lastOpen) return false;
  return daysBetween(lastOpen, now) >= days;
}

export function persistExplanation(ios = false) {
  const base = "下載離線包，或填寫家庭計畫、避難包之後，可以請瀏覽器把資料留在這支手機。瀏覽器仍可能清除資料。";
  if (!ios) return base;
  return base + " iPhone 或 iPad 的 Safari 若把 DaiOne 加到主畫面，資料比較不容易被清掉。";
}
