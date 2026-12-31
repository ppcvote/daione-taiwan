export function emptyFamily() {
  return {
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
    paperNoted: false,
    notes: "",
    shareOptIn: false,
  };
}

export function familySummary(family) {
  const src = { ...emptyFamily(), ...(family || {}) };
  return {
    members: src.members,
    needs: src.needs,
    meds: src.meds,
    mobility: src.mobility,
    infants: src.infants,
    pets: src.pets,
    meet1: src.meet1,
    meet2: src.meet2,
    outOfArea: src.outOfArea,
    contacts: src.contacts,
    phones: src.phones,
    notes: src.notes,
  };
}

export function familyHasContent(family) {
  const src = family || {};
  return Boolean(src.members || src.meet1 || src.meet2 || src.phones || src.outOfArea || src.contacts);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function familyPlanHtml(family, { wallet = false } = {}) {
  const plan = familySummary(family);
  const rows = [
    ["家人", plan.members],
    ["特別需要", [plan.needs, plan.meds, plan.mobility, plan.infants, plan.pets].filter(Boolean).join("；")],
    ["會合地點一", plan.meet1],
    ["會合地點二", plan.meet2],
    ["外縣市聯絡人", plan.outOfArea],
    ["電話", plan.phones || plan.contacts],
    ["備註", plan.notes],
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
  <h1>家庭應變計畫</h1>
  <p>這張紙只從這支手機印出。手機沒電時，紙本還看得到。</p>
  <table>${rows}</table>
  <p>1991 報平安留言平台已在 111 年 12 月 31 日停止。災時親友協尋改用消防防災 e 點通，或全民防災 e 點通 https://bear.emic.gov.tw/MY/#/ 。災區親友現況查詢：https://portal2.emic.gov.tw/FIS2_Develop/Masses/Home/Login 。來源：內政部消防署 111-10-13 公告。</p>
</body></html>`;
}
