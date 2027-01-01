import { useEffect, useRef, useState } from "preact/hooks";
import {
  STRAIGHT_LINE_WARNING,
  guideFix,
  headingFromOrientation,
  needsOrientationPermission,
  relativeTurn,
} from "./compass.js";

function MiniMap({ from, to }) {
  if (!from || !to) return <p class="muted">還沒有位置，小地圖先不畫。</p>;
  const pad = 18;
  const size = 220;
  const minLat = Math.min(from.lat, to.lat);
  const maxLat = Math.max(from.lat, to.lat);
  const minLon = Math.min(from.lon, to.lon);
  const maxLon = Math.max(from.lon, to.lon);
  const span = Math.max(maxLat - minLat, maxLon - minLon, 0.002);
  const midLat = (minLat + maxLat) / 2;
  const midLon = (minLon + maxLon) / 2;
  const project = (lat, lon) => {
    const x = pad + ((lon - (midLon - span / 2)) / span) * (size - pad * 2);
    const y = pad + (((midLat + span / 2) - lat) / span) * (size - pad * 2);
    return [x, y];
  };
  const [x1, y1] = project(from.lat, from.lon);
  const [x2, y2] = project(to.lat, to.lon);
  return (
    <svg class="mini-map" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="北方朝上的直線示意">
      <rect x="0" y="0" width={size} height={size} fill="#f3ede3" stroke="#6b5344" />
      <text x="12" y="20" fill="#2a2118" font-size="14">北</text>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#7a3028" stroke-width="3" />
      <circle cx={x1} cy={y1} r="7" fill="#1a5f78" />
      <circle cx={x2} cy={y2} r="7" fill="#7a3028" />
      <text x={x1 + 10} y={y1 - 8} fill="#1a5f78" font-size="13">你</text>
      <text x={x2 + 10} y={y2 - 8} fill="#7a3028" font-size="13">目的地</text>
    </svg>
  );
}

export function WalkScreen({ place, here, onBack }) {
  const [fix, setFix] = useState(here);
  const [heading, setHeading] = useState(null);
  const [compassState, setCompassState] = useState("idle");
  const [locateNote, setLocateNote] = useState("");
  const [awake, setAwake] = useState(false);
  const [awakeNote, setAwakeNote] = useState("");
  const lockRef = useRef(null);
  const watchRef = useRef(null);
  const orientRef = useRef(null);

  const target = place && Number.isFinite(place.lat) && Number.isFinite(place.lon)
    ? { lat: place.lat, lon: place.lon }
    : null;
  const guide = guideFix(fix, target);
  const turn = relativeTurn(guide?.dir, heading);

  useEffect(() => () => {
    if (watchRef.current != null) navigator.geolocation?.clearWatch(watchRef.current);
    lockRef.current?.release?.().catch(() => {});
    if (orientRef.current) {
      window.removeEventListener("deviceorientation", orientRef.current);
      window.removeEventListener("deviceorientationabsolute", orientRef.current);
    }
  }, []);

  async function startGuide() {
    setLocateNote("");
    if (needsOrientationPermission()) {
      try {
        const result = await DeviceOrientationEvent.requestPermission();
        if (result !== "granted") {
          setCompassState("denied");
        }
      } catch {
        setCompassState("denied");
      }
    }
    if (!orientRef.current) {
      orientRef.current = (event) => {
        const next = headingFromOrientation(event);
        if (next == null) return;
        setHeading(next);
        setCompassState("ready");
      };
      window.addEventListener("deviceorientation", orientRef.current);
      window.addEventListener("deviceorientationabsolute", orientRef.current);
    }
    window.setTimeout(() => {
      setCompassState((state) => (state === "ready" ? state : "none"));
    }, 2500);
    if (!navigator.geolocation) {
      setLocateNote("這支手機沒有定位。若先前已有位置，距離會用那個位置估算。");
      if (here) setFix(here);
      return;
    }
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setFix({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          label: "目前位置",
        });
        setLocateNote("");
      },
      () => {
        setLocateNote("暫時讀不到定位。請到空曠處再試，或改看先前的位置。");
        if (here) setFix((current) => current || here);
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
  }

  async function toggleAwake() {
    if (awake) {
      await lockRef.current?.release?.().catch(() => {});
      lockRef.current = null;
      setAwake(false);
      setAwakeNote("");
      return;
    }
    if (!navigator.wakeLock?.request) {
      setAwakeNote("這支手機不能保持螢幕亮著。");
      return;
    }
    try {
      lockRef.current = await navigator.wakeLock.request("screen");
      setAwake(true);
      setAwakeNote("螢幕會保持亮著，比較耗電。");
    } catch {
      setAwakeNote("無法保持螢幕亮著。");
    }
  }

  if (!place) {
    return (
      <section class="stack">
        <button class="back-link" onClick={onBack}>回地點</button>
        <p class="card">找不到這個地點。可能還沒下載資料，或這個點沒有官方座標。</p>
      </section>
    );
  }

  if (!target) {
    return (
      <section class="stack">
        <button class="back-link" onClick={onBack}>回地點</button>
        <p class="card">這個地點沒有官方座標，不能帶路。</p>
      </section>
    );
  }

  const showArrow = compassState === "ready" && turn != null;

  return (
    <section class="stack walk-guide">
      <button class="back-link" onClick={onBack}>回地點</button>
      <article class="card stack">
        <h2>帶我去</h2>
        <p class="place-title">{place.name}</p>
        <p class="warn-note">{STRAIGHT_LINE_WARNING}</p>
        {compassState === "idle" ? (
          <button class="primary guide-start" type="button" onClick={startGuide}>開始帶我去</button>
        ) : null}
        {showArrow ? (
          <div class="compass-face" aria-hidden="true">
            <div class="compass-arrow" style={{ transform: `rotate(${turn}deg)` }}>▲</div>
          </div>
        ) : null}
        {guide ? <p class="guide-distance">{guide.sentence}</p> : <p>正在取得位置…</p>}
        {guide ? <p class="muted">直線距離 {Math.round(guide.meters)} 公尺。走路時距離會更新。</p> : null}
        {compassState === "none" || compassState === "denied" ? (
          <p>這支手機沒有可用的指南針。請依上面的方向文字走，並對照小地圖。</p>
        ) : null}
        {compassState !== "idle" ? <MiniMap from={fix} to={target} /> : null}
        {locateNote ? <p role="status">{locateNote}</p> : null}
        <p class="muted">指南針和定位會比較耗電。電量低時，請改看文字方向，並把手機收好。</p>
        <label class="row">
          <input type="checkbox" checked={awake} onChange={toggleAwake} />
          保持螢幕亮著
        </label>
        {awakeNote ? <p class="muted">{awakeNote}</p> : null}
        <p class="muted">這項功能不需要網路。定位只留在這支手機。</p>
      </article>
    </section>
  );
}
