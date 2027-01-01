export function extractPhones(text) {
  const source = String(text || "");
  const found = source.match(/(?:\+?886[-\s]?)?0?9\d{2}[-\s]?\d{3}[-\s]?\d{3}|\+?886[-\s]?9\d{8}/g) || [];
  const phones = [];
  for (const item of found) {
    const digits = item.replace(/\D/g, "");
    let local = digits;
    if (local.startsWith("886")) local = "0" + local.slice(3);
    if (local.length === 9 && local.startsWith("9")) local = "0" + local;
    if (/^09\d{8}$/.test(local) && !phones.includes(local)) phones.push(local);
  }
  return phones;
}

export function familyPhones(plan) {
  const households = Array.isArray(plan?.households) && plan.households.length ? plan.households : [plan];
  const chosen = plan?.checkinHouseholdId
    ? households.filter((item) => item.id === plan.checkinHouseholdId)
    : households;
  return extractPhones(chosen.map((item) => [item?.phones, item?.contacts, item?.outOfArea].filter(Boolean).join("\n")).join("\n"));
}

export function checkinMessage({ lat, lon, shelterName } = {}) {
  const coords = Number.isFinite(lat) && Number.isFinite(lon)
    ? `${lat.toFixed(5)}, ${lon.toFixed(5)}`
    : "位置尚未取得";
  const shelter = shelterName ? `最近避難收容：${shelterName}。` : "最近避難收容：尚未取得。";
  return `我平安。位置 ${coords}。${shelter}`;
}

export function smsUri(phones, body, userAgent = "") {
  const list = (phones || []).filter(Boolean).join(",");
  const encoded = encodeURIComponent(body || "");
  if (/iPhone|iPad|iPod/i.test(userAgent)) return `sms:${list}&body=${encoded}`;
  return `sms:${list}?body=${encoded}`;
}
