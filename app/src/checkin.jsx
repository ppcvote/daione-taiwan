import { useMemo, useState } from "preact/hooks";
import { nearest } from "./geo.js";
import { checkinMessage, familyPhones, smsUri } from "./checkin.js";

export function CheckinScreen({ family, here, data, onBack }) {
  const saved = useMemo(() => familyPhones(family), [family]);
  const [typed, setTyped] = useState("");
  const shelter = here ? nearest(data?.["shelters.json"]?.records || [], here.lat, here.lon, 1)[0] : null;
  const [body, setBody] = useState(() => checkinMessage({
    lat: here?.lat,
    lon: here?.lon,
    shelterName: shelter?.name,
  }));
  const [note, setNote] = useState("");
  const phones = saved.length ? saved : typed.split(/[\s,，、]+/).map((item) => item.trim()).filter(Boolean);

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
      <button class="back-link" onClick={onBack}>回更多</button>
      <article class="card stack">
        <h2>報平安</h2>
        <p>簡訊走電話網路。行動網路很弱、甚至只能傳簡訊時，簡訊往往還能送出。這裡只打開手機的簡訊畫面，由你按下傳送。</p>
        <p class="muted">內容、座標和電話都留在這支手機，不會上傳。</p>
        {saved.length ? (
          <p>家庭計畫裡的電話：{saved.join("、")}</p>
        ) : (
          <label class="field">
            還沒有家庭計畫電話，請寫下要傳的號碼
            <input value={typed} onInput={(e) => setTyped(e.target.value)} inputMode="tel" autocomplete="tel" />
          </label>
        )}
        <label class="field">
          傳送前可以改這段文字
          <textarea value={body} onInput={(e) => setBody(e.target.value)} rows="5" />
        </label>
        {!here ? <p class="muted">還沒有定位。可以先改文字，或回地圖定位後再開這一頁。</p> : null}
        <button class="primary" type="button" onClick={openSms}>打開簡訊</button>
        <button type="button" onClick={copyForLine}>複製文字，方便貼到 LINE</button>
        {note ? <p role="status">{note}</p> : null}
      </article>
    </section>
  );
}
