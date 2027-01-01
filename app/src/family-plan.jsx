import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { nearest } from "./geo.js";
import { openPrintSheet } from "./printsheet.js";
import { emptyFamily, familyPlanHtml, familySummary } from "./family-plan.js";

export { emptyFamily, familySummary };

const STEPS = [
  ["intro", "先說明"],
  ["members", "家裡有誰"],
  ["needs", "特別需要"],
  ["meet1", "會合地點一"],
  ["meet2", "會合地點二"],
  ["contact", "外縣市聯絡人"],
  ["phones", "電話寫下來"],
  ["safe", "報平安"],
  ["done", "看一遍"],
];

export function FamilyPlan({ family, onSave, here, data, onBack, onPickMap }) {
  const plan = { ...emptyFamily(), ...(family || {}) };
  const [step, setStep] = useState(0);
  const headingRef = useRef(null);
  const shelters = useMemo(() => {
    if (!here || !data) return [];
    return nearest(data["shelters.json"]?.records || [], here.lat, here.lon, 4);
  }, [here, data]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  function patch(next) {
    onSave({ ...plan, ...next });
  }

  const current = STEPS[step][0];

  return (
    <section class="stack family-plan">
      <button class="back-link" onClick={onBack}>回更多</button>
      <article class="card stack">
        <h2 ref={headingRef} tabIndex={-1}>家庭應變計畫</h2>
        <p>這些內容只存在這支手機的瀏覽器資料庫，不會傳到任何伺服器，也不會因為開啟這個畫面而上傳。</p>
        <p class="muted" aria-live="polite">第 {step + 1} 步，共 {STEPS.length} 步：{STEPS[step][1]}。每一步都可以跳過。</p>
      </article>

      {current === "intro" ? (
        <article class="card stack">
          <p>全民國防應變手冊第 10 頁寫：平時可與家人討論約定緊急會合地點，例如附近防空避難處所、醫院、學校、公園等。</p>
          <p>請另外把同樣內容寫在紙上。手機沒電時，紙本還能用。</p>
        </article>
      ) : null}

      {current === "members" ? (
        <label class="field">
          家裡有誰
          <textarea value={plan.members} onInput={(e) => patch({ members: e.target.value })} />
        </label>
      ) : null}

      {current === "needs" ? (
        <div class="stack">
          <label class="field">常用藥<textarea value={plan.meds} onInput={(e) => patch({ meds: e.target.value })} /></label>
          <label class="field">行動不便<textarea value={plan.mobility} onInput={(e) => patch({ mobility: e.target.value })} /></label>
          <label class="field">嬰幼兒<textarea value={plan.infants} onInput={(e) => patch({ infants: e.target.value })} /></label>
          <label class="field">寵物<textarea value={plan.pets} onInput={(e) => patch({ pets: e.target.value })} /></label>
          <label class="field">其他特別需要<textarea value={plan.needs} onInput={(e) => patch({ needs: e.target.value })} /></label>
        </div>
      ) : null}

      {current === "meet1" || current === "meet2" ? (
        <div class="stack">
          <label class="field">
            {current === "meet1" ? "會合地點一" : "會合地點二"}
            <textarea value={plan[current]} onInput={(e) => patch({ [current]: e.target.value })} />
          </label>
          {shelters.length ? (
            <div class="stack">
              <p>附近的避難收容處所，點一下就填入：</p>
              {shelters.map((item) => (
                <button type="button" key={item.id} onClick={() => patch({ [current]: `${item.name || item.n}${item.address || item.a ? "，" + (item.address || item.a) : ""}` })}>
                  {item.name || item.n}
                </button>
              ))}
            </div>
          ) : (
            <p class="muted">還沒有定位或尚未載入地點時，可以直接打字。也可以先到地圖選位置。</p>
          )}
          <button type="button" onClick={onPickMap}>到地圖選位置</button>
        </div>
      ) : null}

      {current === "contact" ? (
        <label class="field">
          外縣市聯絡人與電話
          <textarea value={plan.outOfArea} onInput={(e) => patch({ outOfArea: e.target.value, contacts: e.target.value })} />
        </label>
      ) : null}

      {current === "phones" ? (
        <div class="stack">
          <label class="field">
            家人電話，寫下來
            <textarea value={plan.phones} onInput={(e) => patch({ phones: e.target.value })} />
          </label>
          <p>請把這些電話另外寫在紙上。手機沒電或沒訊號時，紙本還看得到。</p>
          <label class="row">
            <input type="checkbox" checked={!!plan.paperNoted} onChange={(e) => patch({ paperNoted: e.target.checked })} />
            我知道要另外寫在紙上
          </label>
        </div>
      ) : null}

      {current === "safe" ? (
        <article class="card stack">
          <p>內政部消防署 111 年 10 月 13 日公告：「1991急難通信平臺」之「網路留言板」及「電話語音」將於 111 年 12 月 31 日終止服務。災時報平安改用「親友協尋」，可由「消防防災e點通」App 進入，網頁版是「全民防災e點通」。</p>
          <p>全民防災 e 點通：https://bear.emic.gov.tw/MY/#/</p>
          <p>災區親友現況查詢：https://portal2.emic.gov.tw/FIS2_Develop/Masses/Home/Login</p>
          <p class="muted">來源：https://www.moi.gov.tw/News_Content.aspx?n=9&amp;s=266809</p>
          <button type="button" class="primary" onClick={() => { location.hash = "#/checkin"; }}>打開報平安簡訊</button>
        </article>
      ) : null}

      {current === "done" ? (
        <article class="card stack">
          <p>家人：{plan.members || "未填"}</p>
          <p>會合地點一：{plan.meet1 || "未填"}</p>
          <p>會合地點二：{plan.meet2 || "未填"}</p>
          <p>外縣市聯絡人：{plan.outOfArea || "未填"}</p>
          <p>電話：{plan.phones || "未填"}</p>
          <label class="row">
            <input type="checkbox" checked={!!plan.shareOptIn} onChange={(e) => patch({ shareOptIn: e.target.checked })} />
            下次分享縣市包時，一併放入這份家庭應變計畫
          </label>
          <p class="muted">沒有勾選時，縣市分享包不含家庭資料。家庭卡仍可另外單獨匯出。</p>
          <button type="button" onClick={() => openPrintSheet(familyPlanHtml(plan))}>列印 A4</button>
          <button type="button" onClick={() => openPrintSheet(familyPlanHtml(plan, { wallet: true }))}>列印皮夾小卡</button>
        </article>
      ) : null}

      <div class="row family-nav">
        <button type="button" disabled={step === 0} onClick={() => setStep((n) => Math.max(0, n - 1))}>上一步</button>
        <button type="button" onClick={() => setStep((n) => Math.min(STEPS.length - 1, n + 1))}>跳過</button>
        {step < STEPS.length - 1 ? (
          <button type="button" class="primary" onClick={() => setStep((n) => n + 1)}>下一步</button>
        ) : (
          <button type="button" class="primary" onClick={onBack}>完成</button>
        )}
      </div>
    </section>
  );
}
