export function emptyHousehold(label = "自己家") {
  return {
    id: "home",
    label,
    address: "",
    county: "",
    town: "",
    village: "",
    lat: null,
    lon: null,
    members: "",
    needs: "",
    meds: "",
    mobility: "",
    infants: "",
    pets: "",
    meet1: "",
    meet2: "",
    meet3: "",
    outOfArea: "",
    contacts: "",
    phones: "",
    notes: "",
  };
}

export function emptyFamily() {
  const home = emptyHousehold();
  return {
    ...home,
    households: [home],
    activeId: home.id,
    paperNoted: false,
    shareOptIn: false,
  };
}

function householdFrom(raw, fallbackLabel) {
  const base = emptyHousehold(fallbackLabel);
  const src = raw || {};
  return {
    ...base,
    ...src,
    id: src.id || base.id,
    label: src.label || fallbackLabel,
    lat: Number.isFinite(src.lat) ? src.lat : null,
    lon: Number.isFinite(src.lon) ? src.lon : null,
  };
}

export function normalizeFamily(family) {
  const src = family || {};
  if (Array.isArray(src.households) && src.households.length) {
    const households = src.households.map((item, index) => householdFrom(item, index ? `另一家 ${index}` : "自己家"));
    const activeId = households.some((item) => item.id === src.activeId) ? src.activeId : households[0].id;
    const active = households.find((item) => item.id === activeId) || households[0];
    return {
      ...active,
      households,
      activeId,
      paperNoted: !!src.paperNoted,
      shareOptIn: !!src.shareOptIn,
    };
  }
  const home = householdFrom({ ...src, id: "home", label: src.label || "自己家" }, "自己家");
  return {
    ...home,
    households: [home],
    activeId: home.id,
    paperNoted: !!src.paperNoted,
    shareOptIn: !!src.shareOptIn,
  };
}

export function activeHousehold(family) {
  const plan = normalizeFamily(family);
  return plan.households.find((item) => item.id === plan.activeId) || plan.households[0];
}

export function updateHousehold(family, id, patch) {
  const plan = normalizeFamily(family);
  const households = plan.households.map((item) => (item.id === id ? { ...item, ...patch, id: item.id } : item));
  return normalizeFamily({ ...plan, households, activeId: id });
}

export function addHousehold(family, label) {
  const plan = normalizeFamily(family);
  const id = "h" + Date.now().toString(36);
  const household = emptyHousehold(label || "另一家");
  household.id = id;
  return normalizeFamily({ ...plan, households: [...plan.households, household], activeId: id });
}

export function familySummary(family) {
  const plan = normalizeFamily(family);
  return {
    households: plan.households.map((item) => ({
      id: item.id,
      label: item.label,
      address: item.address,
      county: item.county,
      town: item.town,
      village: item.village,
      lat: item.lat,
      lon: item.lon,
      members: item.members,
      needs: item.needs,
      meds: item.meds,
      mobility: item.mobility,
      infants: item.infants,
      pets: item.pets,
      meet1: item.meet1,
      meet2: item.meet2,
      outOfArea: item.outOfArea,
      contacts: item.contacts,
      phones: item.phones,
      notes: item.notes,
    })),
    members: plan.members,
    needs: plan.needs,
    meds: plan.meds,
    mobility: plan.mobility,
    infants: plan.infants,
    pets: plan.pets,
    meet1: plan.meet1,
    meet2: plan.meet2,
    outOfArea: plan.outOfArea,
    contacts: plan.contacts,
    phones: plan.phones,
    notes: plan.notes,
  };
}

export function familyHasContent(family) {
  const plan = normalizeFamily(family);
  return plan.households.some((item) => item.members || item.meet1 || item.meet2 || item.phones || item.outOfArea || item.contacts || item.address);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function familyPlanHtml(family, { wallet = false, householdId = "", nearest = [] } = {}) {
  const plan = normalizeFamily(family);
  const house = plan.households.find((item) => item.id === householdId) || activeHousehold(plan);
  const nearText = nearest.length
    ? nearest.map((item) => item.name || item.n).filter(Boolean).join("、")
    : "還沒有這一家的位置點，所以沒有列出最近地點";
  const rows = [
    ["這一家", house.label],
    ["地址或位置", [house.county, house.town, house.village, house.address].filter(Boolean).join("")],
    ["家人", house.members],
    ["特別需要", [house.needs, house.meds, house.mobility, house.infants, house.pets].filter(Boolean).join("；")],
    ["會合地點一", house.meet1],
    ["會合地點二", house.meet2],
    ["外縣市聯絡人", house.outOfArea],
    ["電話", house.phones || house.contacts],
    ["最近官方地點", nearText],
    ["備註", house.notes],
  ].map(([label, value]) => `<tr><th>${label}</th><td>${escapeHtml(value || "未填")}</td></tr>`).join("");
  const page = wallet
    ? "@page { size: 90mm 50mm; margin: 4mm; } body { font-size: 9px; }"
    : "@page { size: A4; margin: 12mm; } body { font-size: 12px; }";
  return `<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>家庭應變計畫</title>
<style>
  ${page}
  body { font-family: "PingFang TC", "Noto Sans TC", sans-serif; color: #111; line-height: 1.35; }
  h1 { font-size: ${wallet ? "12px" : "18px"}; margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #444; text-align: left; padding: 3px 5px; vertical-align: top; }
  th { width: 6.2rem; }
  p { margin: 6px 0 0; }
</style></head><body>
  <h1>家庭應變計畫 · ${escapeHtml(house.label)}</h1>
  <p>這張紙只從這支手機印出。手機沒電時，紙本還看得到。</p>
  <table>${rows}</table>
  <p>1991 報平安留言平台已在 111 年 12 月 31 日停止。災時親友協尋改用消防防災 e 點通，或全民防災 e 點通 https://bear.emic.gov.tw/MY/#/ 。災區親友現況查詢：https://portal2.emic.gov.tw/FIS2_Develop/Masses/Home/Login 。來源：內政部消防署 111-10-13 公告。</p>
</body></html>`;
}
