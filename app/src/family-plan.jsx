import { useMemo, useState } from "preact/hooks";
import { nearest } from "./geo.js";
import { openPrintSheet } from "./printsheet.js";
import { activeHousehold, addHousehold, familyPlanHtml, normalizeFamily, updateHousehold } from "./family-plan.js";

export { emptyFamily, familySummary } from "./family-plan.js";

export function FamilyPlan({ family, onSave, here, data, onBack, onPickMap }) {
  const plan = normalizeFamily(family);
  const house = activeHousehold(plan);
  const [label, setLabel] = useState("");
  const point = Number.isFinite(house.lat) && Number.isFinite(house.lon)
    ? { lat: house.lat, lon: house.lon }
    : here;
  const shelters = useMemo(() => {
    if (!point || !data) return [];
    return nearest(data["shelters.json"]?.records || [], point.lat, point.lon, 4);
  }, [point?.lat, point?.lon, data]);
  const tsunami = useMemo(() => {
    if (!point || !data) return [];
    const records = data["tsunami-shelters.json"]?.records || (data["shelters.json"]?.records || []).filter((item) => String(item.hazards || item.hz || "").includes("海嘯"));
    return nearest(records, point.lat, point.lon, 2);
  }, [point?.lat, point?.lon, data]);

  function saveHouse(patch) {
    onSave(updateHousehold(plan, house.id, patch));
  }

  function printHouse(wallet = false) {
    openPrintSheet(familyPlanHtml(plan, { wallet, householdId: house.id, nearest: shelters }));
  }

  return (
    <section class="stack family-plan">
      <button class="back-link" onClick={onBack}>回更多</button>
      <article class="card stack">
        <h2>家庭應變計畫</h2>
        <p>可以記下自己家，也可以另記爸媽家。每一家有自己的位置、附近地點、電話和特別需要。這些內容只存在這支手機，不會上傳。</p>
        <div class="row">
          {plan.households.map((item) => (
            <button key={item.id} class={item.id === house.id ? "primary" : ""} onClick={() => onSave(normalizeFamily({ ...plan, activeId: item.id }))}>
              {item.label || "未命名"}
            </button>
          ))}
        </div>
        <label class="field">
          新增一家，例如爸媽家
          <input value={label} onInput={(e) => setLabel(e.target.value)} />
        </label>
        <button type="button" onClick={() => { onSave(addHousehold(plan, label.trim() || "另一家")); setLabel(""); }}>新增這一家</button>
      </article>

      <article class="card stack">
        <h3>{house.label}</h3>
        <label class="field">這一家的名稱<input value={house.label} onInput={(e) => saveHouse({ label: e.target.value })} /></label>
        <label class="field">縣市<input value={house.county} onInput={(e) => saveHouse({ county: e.target.value })} /></label>
        <label class="field">鄉鎮市區<input value={house.town} onInput={(e) => saveHouse({ town: e.target.value })} /></label>
        <label class="field">村里<input value={house.village} onInput={(e) => saveHouse({ village: e.target.value })} /></label>
        <label class="field">地址或位置說明<textarea value={house.address} onInput={(e) => saveHouse({ address: e.target.value })} /></label>
        <button type="button" onClick={() => {
          if (!here) return;
          saveHouse({ lat: here.lat, lon: here.lon, address: house.address || here.label || "地圖上選的位置" });
        }}>把目前地圖位置存成這一家</button>
        <button type="button" onClick={onPickMap}>到地圖選位置</button>
        {Number.isFinite(house.lat) ? <p class="muted">這一家已有位置點。附近地點依這個點計算。</p> : <p class="muted">還沒有這一家的位置點。可以先用地圖目前的位置。只寫地址、沒有位置點時，不會猜座標。</p>}
      </article>

      <article class="card stack">
        <label class="field">家裡有誰<textarea value={house.members} onInput={(e) => saveHouse({ members: e.target.value })} /></label>
        <label class="field">常用藥<textarea value={house.meds} onInput={(e) => saveHouse({ meds: e.target.value })} /></label>
        <label class="field">行動不便<textarea value={house.mobility} onInput={(e) => saveHouse({ mobility: e.target.value })} /></label>
        <label class="field">嬰幼兒<textarea value={house.infants} onInput={(e) => saveHouse({ infants: e.target.value })} /></label>
        <label class="field">寵物<textarea value={house.pets} onInput={(e) => saveHouse({ pets: e.target.value })} /></label>
        <label class="field">其他特別需要<textarea value={house.needs} onInput={(e) => saveHouse({ needs: e.target.value })} /></label>
        <label class="field">會合地點一<textarea value={house.meet1} onInput={(e) => saveHouse({ meet1: e.target.value })} /></label>
        <label class="field">會合地點二<textarea value={house.meet2} onInput={(e) => saveHouse({ meet2: e.target.value })} /></label>
        <label class="field">外縣市聯絡人<textarea value={house.outOfArea} onInput={(e) => saveHouse({ outOfArea: e.target.value, contacts: e.target.value })} /></label>
        <label class="field">電話<textarea value={house.phones} onInput={(e) => saveHouse({ phones: e.target.value })} /></label>
        <label class="field">備註<textarea value={house.notes} onInput={(e) => saveHouse({ notes: e.target.value })} /></label>
      </article>

      <article class="card stack">
        <h3>這一家附近</h3>
        {!Number.isFinite(house.lat) && here ? <p class="muted">這一家還沒有自己的位置點。下面先用這支手機目前的位置，不是這一家的地址。</p> : null}
        {shelters.length ? shelters.map((item) => (
          <button type="button" key={item.id} onClick={() => saveHouse({ meet1: house.meet1 || `${item.name}${item.address ? "，" + item.address : ""}` })}>
            {item.name}
          </button>
        )) : <p class="muted">有位置點並載入地點資料後，這裡會列出最近的避難收容處所。</p>}
        {tsunami.length ? <p class="muted">適用海嘯的官方收容處所：{tsunami.map((item) => item.name).join("、")}。這不是海嘯潛勢區。</p> : null}
      </article>

      <article class="card stack">
        <label class="row">
          <input type="checkbox" checked={!!plan.shareOptIn} onChange={(e) => onSave({ ...plan, shareOptIn: e.target.checked })} />
          下次分享縣市包時，一併放入家庭應變計畫
        </label>
        <button type="button" onClick={() => printHouse(false)}>列印這一家的 A4</button>
        <button type="button" onClick={() => printHouse(true)}>列印這一家的皮夾小卡</button>
        <button type="button" class="primary" onClick={() => { location.hash = "#/checkin"; }}>打開報平安簡訊</button>
      </article>
    </section>
  );
}
