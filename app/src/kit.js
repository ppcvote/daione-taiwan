import { KIT_ITEMS } from "./guides.js";

const EXPIRY_IDS = new Set(["food", "meds", "home-food", "home-aid", "baby", "pet"]);

export function defaultKit() {
  return KIT_ITEMS.map((item) => ({
    id: item.id,
    label: item.label,
    group: item.group,
    qty: "1",
    expiry: "",
    checked: false,
    custom: false,
    source: item.source,
    page: item.page,
    tracksExpiry: EXPIRY_IDS.has(item.id),
  }));
}

export function migrateKit(saved, legacyChecks) {
  if (Array.isArray(saved) && saved.length) return saved;
  const items = defaultKit();
  if (legacyChecks && typeof legacyChecks === "object") {
    for (const item of items) item.checked = !!legacyChecks[item.id];
  }
  return items;
}

export function kitProgress(items) {
  const total = items.length;
  const done = items.filter((item) => item.checked).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function expiryReminders(items, today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const soon = [];
  for (const item of items) {
    if (!item.expiry) continue;
    const date = new Date(item.expiry + "T00:00:00");
    if (Number.isNaN(date.getTime())) continue;
    const days = Math.round((date - start) / 86400000);
    if (days < 0) soon.push({ ...item, days, status: "已過期" });
    else if (days <= 30) soon.push({ ...item, days, status: days === 0 ? "今天到期" : `${days} 天內到期` });
  }
  return soon.sort((a, b) => a.days - b.days);
}
