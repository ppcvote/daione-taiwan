import { useEffect, useRef, useState } from "preact/hooks";
import { bluetoothSupport, connectMeshtastic } from "./mesh-ble.js";

export function MeshScreen({ onBack }) {
  const support = bluetoothSupport();
  const [status, setStatus] = useState(support.ok ? "尚未連線。" : support.reason);
  const [text, setText] = useState("");
  const [log, setLog] = useState([]);
  const link = useRef(null);

  useEffect(() => () => link.current?.disconnect(), []);

  function note(line) {
    setLog((prev) => [line, ...prev].slice(0, 12));
  }

  async function connect() {
    setStatus("請在系統清單裡選你的 Meshtastic 節點。");
    try {
      link.current = await connectMeshtastic((event) => {
        if (event?.error) note(event.error);
        if (event?.packet?.text) note(`收到：${event.packet.text}`);
        if (event?.packet?.position?.lat != null) {
          note(`收到位置：${event.packet.position.lat.toFixed(5)}, ${event.packet.position.lon.toFixed(5)}`);
        }
      });
      setStatus(`已連上 ${link.current.name}。預設頻道可收發短訊。`);
    } catch (err) {
      setStatus(err.message || String(err));
    }
  }

  async function send() {
    const body = text.trim();
    if (!body || !link.current) return;
    if (new TextEncoder().encode(body).length > 200) {
      setStatus("短訊請縮短一點，這次上限是 200 位元組。");
      return;
    }
    try {
      await link.current.sendText(body);
      note(`已送出：${body}`);
      setText("");
      setStatus("短訊已交給節點。對方要在同一個預設頻道才收得到。");
    } catch (err) {
      setStatus(err.message || String(err));
    }
  }

  async function sharePosition() {
    if (!link.current) return;
    if (!navigator.geolocation) {
      setStatus("這支手機無法定位，所以沒有送出位置。");
      return;
    }
    setStatus("正在讀取位置…");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await link.current.sendPosition(pos.coords.latitude, pos.coords.longitude);
          setStatus("位置已交給節點，走預設頻道。");
        } catch (err) {
          setStatus(err.message || String(err));
        }
      },
      () => setStatus("定位失敗，沒有送出位置。"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  }

  return (
    <section class="stack">
      <button class="back-link" onClick={onBack}>回更多</button>
      <h2>Meshtastic 短訊</h2>
      <p class="review-status">實驗功能，未審閱</p>
      <article class="card stack">
        <h3>這是什麼</h3>
        <p>Meshtastic 用 LoRa 無線電在附近的節點之間傳短訊。它需要另外購買的 LoRa 裝置，手機本身不能直接組成這個網路。</p>
        <p>這是離網文字，不是通話，也不能取代 119、112 或現場人員。</p>
        <p>國家通訊傳播委員會〈低功率射頻器材技術規範〉寫明：其他種類物聯網器材的使用頻率是 920 MHz 至 925 MHz；設在室內或特殊場所時，最大峰值輸出功率 1 W 以下，設在室外時 0.5 W 以下。這份規範沒有寫 Meshtastic 這個名稱。使用前請核對你的器材是否符合 NCC 現行規定。來源：<a href="https://ncclaw.ncc.gov.tw/Download.ashx?pfid=0000404450">低功率射頻器材技術規範</a>，第 5.8.1.1 款與第 5.8.1.2 款。</p>
      </article>
      {!support.ok ? <p class="card" role="status">{support.reason}</p> : null}
      {support.ok ? (
        <article class="card stack">
          <button class="primary" onClick={connect}>連接 Meshtastic 節點</button>
          <label class="field">
            短訊
            <textarea value={text} onInput={(e) => setText(e.target.value)} maxlength={120} />
          </label>
          <button class="primary" onClick={send} disabled={!text.trim()}>送到預設頻道</button>
          <button onClick={sharePosition}>分享我的位置</button>
          <p role="status">{status}</p>
          {log.map((line) => <p class="muted" key={line}>{line}</p>)}
        </article>
      ) : null}
    </section>
  );
}
