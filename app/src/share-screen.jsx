import { useEffect, useState } from "preact/hooks";
import qrcode from "qrcode-generator";

function appUrl() {
  const url = new URL(location.href);
  url.hash = "";
  return url.toString();
}

function QrBlock({ value }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    setSvg(qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
  }, [value]);
  return (
    <div class="qr-box">
      <div class="qr-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <p class="muted">對方若還有行動網路，可以掃這個碼打開同一個 App。</p>
      <p class="qr-url">{value}</p>
    </div>
  );
}

export function ShareScreen({ ready, county, shareStatus, onSharePack, onShareFamily, onImport, onBack }) {
  const url = appUrl();
  return (
    <section class="stack share-screen">
      <button class="back-link" onClick={onBack}>回更多</button>
      <h2>分享給旁邊的人</h2>
      <p>沒有網路時，把縣市包用手機的分享選單傳過去。iPhone 可用 AirDrop，Android 可用附近分享或藍牙。對方匯入時會核對 SHA-256，不符就不寫入。</p>
      <p class="muted">家庭應變計畫只在你勾選同意時才會放進縣市包。沒有勾選就不會帶出去。</p>
      <button class="primary" onClick={onSharePack} disabled={!ready}>
        {ready ? `分享${county || ""}離線包` : "請先查一次附近，或下載縣市離線包"}
      </button>
      <button onClick={onShareFamily}>分享家庭緊急卡</button>
      <label class="btn primary">
        匯入旁邊的人傳來的檔
        <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
      </label>
      {shareStatus ? <p class="share-status" role="status">{shareStatus}</p> : null}
      <article class="card stack">
        <h3>還有網路時，用這個碼</h3>
        <QrBlock value={url} />
      </article>
    </section>
  );
}
