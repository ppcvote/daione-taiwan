import { useMemo, useState } from "preact/hooks";
import { nearest } from "./geo.js";
import { checkinMessage, familyPhones, smsUri } from "./checkin.js";
import { normalizeFamily } from "./family-plan.js";

export function CheckinScreen({ family, here, data, onBack }) {
  const plan = useMemo(() => normalizeFamily(family), [family]);
  const [householdId, setHouseholdId] = useState(plan.activeId);
  const house = plan.households.find((item) => item.id === householdId) || plan.households[0];
  const saved = useMemo(() => familyPhones({ ...plan, checkinHouseholdId: house.id }), [plan, house.id]);
  const [typed, setTyped] = useState("");
  const point = Number.isFinite(house.lat) && Number.isFinite(house.lon) ? { lat: house.lat, lon: house.lon } : here;
  const shelter = point ? nearest(data?.["shelters.json"]?.records || [], point.lat, point.lon, 1)[0] : null;
  const [body, setBody] = useState(() => checkinMessage({
    lat: point?.lat,
    lon: point?.lon,
    shelterName: shelter?.name,
  }));
  const [note, setNote] = useState("");
  const phones = saved.length ? saved : typed.split(/[\s,，、]+/).map((item) => item.trim()).filter(Boolean);

  function chooseHousehold(id) {
    const next = plan.households.find((item) => item.id === id) || plan.households[0];
    const nextPoint = Number.isFinite(next.lat) && Number.isFinite(next.lon) ? { lat: next.lat, lon: next.lon } : here;
    const nextShelter = nextPoint ? nearest(data?.["shelters.json"]?.records || [], nextPoint.lat, nextPoint.lon, 1)[0] : null;
    setHouseholdId(next.id);
    setBody(checkinMessage({ lat: nextPoint?.lat, lon: nextPoint?.lon, shelterName: nextShelter?.name }));
  }

  function openSms() {
    if (!phones.length) {
      setNote("請先寫下要傳的電話。");
      return;
    }
    location.href = smsUri(phones, body, navigator.userAgent);
    setNote("已打開手機的簡訊畫面。請你自己確認內容後再按傳送。這個 App 不會代你送出。");
  }

  async function copyForLine() {
    try {
      await navigator.clipboard.writeText(body);
      setNote("已複製。可以貼到 LINE。");
    } catch {
      setNote("這支手機無法自動複製，請長按文字自己複製。");
    }
  }

  return (
    <section class="stack">
      <button class="back-link" onClick={onBack}>返回</button>
      <article class="card stack">
        <h2>報平安</h2>
        <button class="primary" type="button" onClick={openSms}>打開簡訊</button>
        <p>簡訊走電話網路。行動網路很弱、甚至只能傳簡訊時，簡訊往往還能送出。這裡只打開手機的簡訊畫面，由你按下傳送。</p>
        <p class="muted">內容、座標和電話都留在這支手機，不會上傳。</p>
        {plan.households.length > 1 ? (
          <label class="field">
            這次報哪一家
            <select value={house.id} onChange={(e) => chooseHousehold(e.target.value)}>
              {plan.households.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
        ) : null}
        {saved.length ? (
          <p>{house.label}的電話：{saved.join("、")}</p>
        ) : (
          <label class="field">
            這一家還沒有電話，請寫下要傳的號碼
            <input value={typed} onInput={(e) => setTyped(e.target.value)} inputMode="tel" autocomplete="tel" />
          </label>
        )}
        <label class="field">
          傳送前可以改這段文字
          <textarea value={body} onInput={(e) => setBody(e.target.value)} rows="5" />
        </label>
        {!point ? <p class="muted">這一家還沒有位置，也還沒有目前定位。可以先改文字。</p> : null}
        <button type="button" onClick={copyForLine}>複製文字，方便貼到 LINE</button>
        {note ? <p role="status">{note}</p> : null}
      </article>
    </section>
  );
}
