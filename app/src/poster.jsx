import { useEffect, useMemo, useState } from "preact/hooks";
import { detectDataRoot, fetchDataFile } from "./paths.js";
import { openPrintSheet } from "./printsheet.js";
import { featureCentroid, posterGroups, posterHtml, villageIndex } from "./poster.js";

function appUrl() {
  const url = new URL(location.href);
  url.hash = "";
  return url.toString();
}

export function PosterScreen({ data, here, manifest, onBack, onNeedData }) {
  const [villages, setVillages] = useState(data?.["boundary-village.geojson"] || null);
  const [county, setCounty] = useState("");
  const [town, setTown] = useState("");
  const [village, setVillage] = useState("");
  const [useHere, setUseHere] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (villages) return;
    let cancel = false;
    (async () => {
      try {
        const root = await detectDataRoot();
        const res = await fetchDataFile(root, "boundary-village.geojson");
        if (!res.ok) throw new Error("村里界還沒下載。");
        const geo = await res.json();
        if (!cancel) setVillages(geo);
      } catch (err) {
        if (!cancel) setNote(err.message || "村里界還沒準備好。請先連線，或下載全國資料。");
      }
    })();
    return () => { cancel = true; };
  }, [villages]);

  const index = useMemo(() => villageIndex(villages), [villages]);
  const towns = index.towns[county] || [];
  const villageRows = index.villages[county + "\t" + town] || [];
  const chosen = villageRows.find((row) => row.name === village);
  const centroid = chosen ? featureCentroid(chosen.feature) : null;
  const point = useHere && here ? { lat: here.lat, lon: here.lon } : centroid;
  const pointLabel = useHere && here ? "你目前的位置" : (village ? `${county}${town}${village}的村里中心` : "所選位置");

  function printPoster(paper) {
    if (!point) {
      setNote("請先選村里。");
      return;
    }
    if (!data?.["shelters.json"] && !data?.["airraid.json"]) {
      setNote("避難點資料還沒載入。請先選縣市，或下載離線資料。");
      return;
    }
    const html = posterHtml({
      title: `${county}${town}${village}防災海報`,
      pointLabel,
      groups: posterGroups(data, point),
      generatedAt: manifest?.generatedAt || "",
      appUrl: appUrl(),
      paper,
    });
    openPrintSheet(html);
  }

  return (
    <section class="stack">
      <button class="back-link" onClick={onBack}>回更多</button>
      <article class="card stack">
        <h2>村里海報</h2>
        <p>選縣市、鄉鎮市區、村里後，用官方點位排出最近的防空避難、避難收容、AED 和醫院。海報在這支手機上產生，可以印成 A4 或 A3。</p>
        <label class="field">
          縣市
          <select value={county} onChange={(e) => { setCounty(e.target.value); setTown(""); setVillage(""); onNeedData?.(e.target.value); }}>
            <option value="">請選擇</option>
            {index.counties.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label class="field">
          鄉鎮市區
          <select value={town} disabled={!county} onChange={(e) => { setTown(e.target.value); setVillage(""); }}>
            <option value="">請選擇</option>
            {towns.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label class="field">
          村里
          <select value={village} disabled={!town} onChange={(e) => setVillage(e.target.value)}>
            <option value="">請選擇</option>
            {villageRows.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
          </select>
        </label>
        <label class="row">
          <input type="checkbox" checked={useHere} disabled={!here} onChange={(e) => setUseHere(e.target.checked)} />
          改用我目前的位置計算距離
        </label>
        {centroid ? <p class="muted">村里中心約 {centroid.lat.toFixed(4)}, {centroid.lon.toFixed(4)}。</p> : null}
        <button class="primary" type="button" onClick={() => printPoster("A4")}>列印 A4</button>
        <button type="button" onClick={() => printPoster("A3")}>列印 A3</button>
        {note ? <p role="status">{note}</p> : null}
        <p class="muted">黑白列印也能看。緊急電話已對過官方頁面：110 見警政署，119 與 112 見消防署，1999 見全民國防應變手冊。</p>
      </article>
    </section>
  );
}
