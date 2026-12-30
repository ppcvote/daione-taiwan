import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import maplibregl from "maplibre-gl";
import { GUIDES, KIT_ITEMS } from "./guides.js";
import { idbClear, idbGet, idbSet } from "./db.js";
import { buildIndex, searchIndex } from "./search.js";
import { formatDistance, nearest, recordsToGeoJSON } from "./geo.js";
import { detectDataRoot, detectHandbookRoot, fetchDataFile, fetchHandbookFile } from "./paths.js";

const TABS = [
  ["map", "地圖"],
  ["search", "搜尋"],
  ["near", "附近"],
  ["guide", "指引"],
  ["more", "更多"],
];

const LAYERS = [
  ["shelters", "避難收容", "#0f6b4c"],
  ["airraid", "防空避難", "#1d4e89"],
  ["aed", "AED", "#b42318"],
  ["fire", "消防", "#b45309"],
  ["police", "警察", "#3f3f46"],
  ["eoc", "應變中心", "#6d28d9"],
];

const DATA_FILES = [
  "manifest.json",
  "shelters.json",
  "airraid.json",
  "aed.json",
  "fire.json",
  "police.json",
  "eoc.json",
  "boundary-county.geojson",
  "boundary-town.geojson",
  "boundary-village.geojson",
  "debris.geojson",
  "landslide.geojson",
  "flood-24h350.geojson",
  "flood-24h650.geojson",
  "handbook-pages.json",
  "sources.json",
];

function expandRecord(rec, sources) {
  if (!rec || rec.name) return rec;
  return {
    id: rec.id,
    name: rec.n,
    address: rec.a,
    county: rec.c,
    town: rec.t || "",
    village: rec.v || "",
    lon: rec.x,
    lat: rec.y,
    capacity: rec.cap || "",
    phone: rec.ph || "",
    hazards: rec.hz || "",
    floor: rec.fl || "",
    placement: rec.pl || "",
    hours: rec.hr || "",
    coordQuality: rec.q,
    sourceId: rec.s,
    source: sources?.[rec.s] || { datasetId: rec.s },
    type: "",
  };
}

function expandBundle(bundle) {
  const sources = bundle["sources.json"] || {};
  for (const key of ["shelters", "airraid", "aed", "fire", "police", "eoc"]) {
    const layer = bundle[key + ".json"];
    if (layer?.records) layer.records = layer.records.map((rec) => expandRecord(rec, sources));
  }
  return bundle;
}

function layerLabel(key) {
  return LAYERS.find(([id]) => id === key)?.[1] || key;
}

function route() {
  const hash = location.hash.replace(/^#\/?/, "") || "map";
  return hash.split("?")[0];
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function daysSince(iso) {
  if (!iso) return 0;
  return (Date.now() - new Date(iso).getTime()) / 86400000;
}

export function App() {
  const [tab, setTab] = useState(route());
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "system");
  const [ready, setReady] = useState(false);
  const [manifest, setManifest] = useState(null);
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [installEvent, setInstallEvent] = useState(null);
  const [persistState, setPersistState] = useState("尚未請求");
  const [online, setOnline] = useState(navigator.onLine);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [here, setHere] = useState(null);
  const [manualCounty, setManualCounty] = useState("");
  const [manualTown, setManualTown] = useState("");
  const [pickMode, setPickMode] = useState(false);
  const [handbookHit, setHandbookHit] = useState(null);
  const [estimate, setEstimate] = useState("");
  const pickModeRef = useRef(false);
  const dataRootRef = useRef("/data/");
  const [handbookRoot, setHandbookRoot] = useState("/handbooks/");
  const [nearType, setNearType] = useState("shelters");
  const [checks, setChecks] = useState({});
  const [family, setFamily] = useState({
    members: "",
    meet1: "",
    meet2: "",
    meet3: "",
    contacts: "",
    meds: "",
    notes: "",
  });
  const indexRef = useRef(null);
  const mapNode = useRef(null);
  const mapRef = useRef(null);
  const [layerOn, setLayerOn] = useState({
    shelters: true,
    airraid: true,
    aed: false,
    fire: false,
    police: false,
    eoc: false,
    debris: false,
    landslide: false,
    flood350: false,
    flood650: false,
    village: false,
  });

  useEffect(() => {
    const onHash = () => setTab(route());
    addEventListener("hashchange", onHash);
    const onOnline = () => setOnline(navigator.onLine);
    addEventListener("online", onOnline);
    addEventListener("offline", onOnline);
    const onInstall = (e) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    addEventListener("beforeinstallprompt", onInstall);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("online", onOnline);
      removeEventListener("offline", onOnline);
      removeEventListener("beforeinstallprompt", onInstall);
    };
  }, []);

  useEffect(() => {
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    (async () => {
      if (navigator.storage?.persist) {
        const already = await navigator.storage.persisted?.();
        if (already) setPersistState("已持久保存");
        else {
          const ok = await navigator.storage.persist();
          setPersistState(ok ? "已持久保存" : "瀏覽器尚未允許持久保存，請加入主畫面並定期開啟");
        }
      }
      const savedChecks = await idbGet("checks");
      if (savedChecks) setChecks(savedChecks);
      const savedFamily = await idbGet("family");
      if (savedFamily) setFamily(savedFamily);
      const cached = await idbGet("bundle");
      if (cached?.manifest) {
        const expanded = expandBundle(cached);
        setManifest(expanded.manifest);
        setData(expanded);
        indexRef.current = buildIndex(makeDocs(expanded));
        setReady(true);
      }
      detectHandbookRoot().then(setHandbookRoot).catch(() => {});
      navigator.storage?.estimate?.().then((e) => {
        if (!e) return;
        const used = ((e.usage || 0) / 1048576).toFixed(1);
        const quota = ((e.quota || 0) / 1048576).toFixed(0);
        setEstimate(`已用約 ${used} MB，可用額度約 ${quota} MB`);
      });
    })().catch((err) => setError(String(err)));
  }, []);

  useEffect(() => {
    pickModeRef.current = pickMode;
  }, [pickMode]);

  async function downloadAll() {
    setError("");
    setProgress({ done: 0, total: DATA_FILES.length, label: "讀取清單" });
    try {
      const cache = await caches.open("offline-prep-data");
      const dataRoot = await detectDataRoot();
      const handbookRoot = await detectHandbookRoot();
      dataRootRef.current = dataRoot;
      setHandbookRoot(handbookRoot);
      const manifestRes = await fetchDataFile(dataRoot, "manifest.json");
      if (!manifestRes.ok) throw new Error("無法讀取資料清單");
      const manifestBuf = await manifestRes.arrayBuffer();
      const man = JSON.parse(new TextDecoder().decode(manifestBuf));
      await cache.put(dataRoot + "manifest.json", new Response(manifestBuf, { headers: { "Content-Type": "application/json" } }));
      const loaded = { manifest: man };
      let done = 1;
      for (const file of DATA_FILES) {
        if (file === "manifest.json") continue;
        setProgress({ done, total: DATA_FILES.length, label: file });
        const res = await fetchDataFile(dataRoot, file);
        if (!res.ok) throw new Error("下載失敗：" + file);
        const buf = await res.arrayBuffer();
        const expected = (man.files || []).find((f) => f.path === file);
        if (expected) {
          const hex = await sha256Hex(buf);
          if (hex !== expected.sha256) throw new Error("雜湊不符：" + file);
        }
        await cache.put(dataRoot + file, new Response(buf, { headers: { "Content-Type": res.headers.get("Content-Type") || "application/json" } }));
        const text = new TextDecoder().decode(buf);
        loaded[file] = JSON.parse(text);
        done += 1;
      }
      for (const book of man.handbooks || []) {
        const res = await fetchHandbookFile(handbookRoot, book.file || "");
        if (res.ok) {
          const buf = await res.arrayBuffer();
          if (book.sha256) {
            const hex = await sha256Hex(buf);
            if (hex !== book.sha256) throw new Error("手冊雜湊不符：" + book.title);
          }
          await cache.put(handbookRoot + book.file, new Response(buf, { headers: { "Content-Type": "application/pdf" } }));
        }
      }
      const expanded = expandBundle(loaded);
      await idbSet("bundle", loaded);
      setManifest(man);
      setData(expanded);
      indexRef.current = buildIndex(makeDocs(expanded));
      setReady(true);
      setProgress(null);
    } catch (err) {
      setProgress(null);
      setError(err.message || String(err));
    }
  }

  const counties = useMemo(() => {
    const feats = data?.["boundary-county.geojson"]?.features || [];
    return feats
      .map((f) => f.properties?.COUNTYNAME || f.properties?.name)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "zh-Hant"));
  }, [data]);

  const towns = useMemo(() => {
    const feats = data?.["boundary-town.geojson"]?.features || [];
    return feats
      .filter((f) => !manualCounty || f.properties?.COUNTYNAME === manualCounty)
      .map((f) => f.properties?.TOWNNAME)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "zh-Hant"));
  }, [data, manualCounty]);

  useEffect(() => {
    if (tab !== "search" || !indexRef.current) return;
    setResults(searchIndex(indexRef.current, query));
  }, [query, tab, ready]);

  useEffect(() => {
    if (tab !== "map" || !ready || !mapNode.current || !data) return;
    if (mapRef.current) {
      mapRef.current.resize();
      return;
    }
    let map;
    try {
      map = new maplibregl.Map({
        container: mapNode.current,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: "bg", type: "background", paint: { "background-color": "#d7e3d4" } }],
        },
        center: [120.96, 23.7],
        zoom: 7,
        localIdeographFontFamily: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
        attributionControl: false,
      });
    } catch (err) {
      setError("此地圖需要 WebGL。請改用清單與附近搜尋。");
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      const addLine = (id, file, color) => {
        const geo = data[file];
        if (!geo) return;
        map.addSource(id, { type: "geojson", data: geo });
        map.addLayer({
          id,
          type: "line",
          source: id,
          paint: { "line-color": color, "line-width": id === "county" ? 1.6 : 0.6 },
        });
      };
      addLine("county", "boundary-county.geojson", "#234338");
      addLine("town", "boundary-town.geojson", "#6d847a");
      if (data["boundary-village.geojson"]) {
        map.addSource("village", { type: "geojson", data: data["boundary-village.geojson"] });
        map.addLayer({
          id: "village",
          type: "line",
          source: "village",
          layout: { visibility: layerOn.village ? "visible" : "none" },
          paint: { "line-color": "#8aa399", "line-width": 0.4 },
        });
      }
      const addFill = (id, file, color) => {
        const geo = data[file];
        if (!geo) return;
        map.addSource(id, { type: "geojson", data: geo });
        map.addLayer({
          id,
          type: "fill",
          source: id,
          layout: { visibility: "none" },
          paint: { "fill-color": color, "fill-opacity": 0.28 },
        });
      };
      addFill("debris", "debris.geojson", "#a16207");
      addFill("landslide", "landslide.geojson", "#9f1239");
      addFill("flood350", "flood-24h350.geojson", "#0369a1");
      addFill("flood650", "flood-24h650.geojson", "#1e3a8a");
      for (const [key, , color] of LAYERS) {
        const records = data[key + ".json"]?.records || [];
        map.addSource(key, {
          type: "geojson",
          data: recordsToGeoJSON(records),
          cluster: true,
          clusterRadius: 42,
          clusterMaxZoom: 13,
        });
        map.addLayer({
          id: key + "-cluster",
          type: "circle",
          source: key,
          filter: ["has", "point_count"],
          layout: { visibility: layerOn[key] ? "visible" : "none" },
          paint: {
            "circle-color": color,
            "circle-radius": ["step", ["get", "point_count"], 12, 40, 16, 200, 22],
            "circle-opacity": 0.82,
          },
        });
        map.addLayer({
          id: key,
          type: "circle",
          source: key,
          filter: ["!", ["has", "point_count"]],
          layout: { visibility: layerOn[key] ? "visible" : "none" },
          paint: {
            "circle-radius": key === "airraid" ? 4 : 6,
            "circle-color": color,
            "circle-stroke-width": 1,
            "circle-stroke-color": "#ffffff",
          },
        });
        map.on("click", key + "-cluster", (e) => {
          const feature = e.features?.[0];
          const clusterId = feature?.properties?.cluster_id;
          const source = map.getSource(key);
          if (!feature || clusterId == null || !source?.getClusterExpansionZoom) return;
          source.getClusterExpansionZoom(clusterId).then((zoom) => {
            map.easeTo({ center: feature.geometry.coordinates, zoom });
          }).catch(() => {});
        });
        map.on("click", key, (e) => {
          if (pickModeRef.current) return;
          const id = e.features?.[0]?.properties?.id;
          const rec = records.find((r) => r.id === id);
          if (rec) setSelected(rec);
        });
      }
      map.on("click", (e) => {
        if (!pickModeRef.current) return;
        setHere({ lat: e.lngLat.lat, lon: e.lngLat.lng, label: "地圖選點" });
        setPickMode(false);
      });
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [tab, ready, data]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    for (const key of Object.keys(layerOn)) {
      for (const id of [key, key + "-cluster"]) {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layerOn[key] ? "visible" : "none");
      }
    }
  }, [layerOn]);

  function locate() {
    if (!navigator.geolocation) {
      setError("此裝置無法定位，請改用手動選擇縣市或在地圖上選點。");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "目前定位" };
        setHere(next);
        mapRef.current?.flyTo({ center: [next.lon, next.lat], zoom: 13 });
      },
      () => setError("定位失敗或未允許。定位只在本機使用，不會上傳。請改用手動位置。"),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
    );
  }

  function useManualCenter() {
    const townFeat = manualTown
      ? (data?.["boundary-town.geojson"]?.features || []).find(
          (f) => f.properties?.TOWNNAME === manualTown && (!manualCounty || f.properties?.COUNTYNAME === manualCounty),
        )
      : null;
    const feat = townFeat || (data?.["boundary-county.geojson"]?.features || []).find(
      (f) => (f.properties?.COUNTYNAME || "") === manualCounty,
    );
    if (!feat) return;
    const center = centroid(feat.geometry);
    if (!center) return;
    const label = townFeat ? `${manualCounty}${manualTown}` : manualCounty;
    setHere({ lat: center[1], lon: center[0], label });
    mapRef.current?.flyTo({ center, zoom: townFeat ? 12 : 10 });
  }

  const nearList = useMemo(() => {
    if (!here || !data) return [];
    const records = data[nearType + ".json"]?.records || [];
    return nearest(records, here.lat, here.lon, 15);
  }, [here, data, nearType]);

  const stale = manifest && daysSince(manifest.generatedAt) > (manifest.staleAfterDays || 180);

  async function saveChecks(next) {
    setChecks(next);
    await idbSet("checks", next);
  }
  async function saveFamily(next) {
    setFamily(next);
    await idbSet("family", next);
  }

  return (
    <>
      <header class="appbar">
        <div class="row" style="justify-content:space-between">
          <h1>離線防災</h1>
          <span class="muted" style="color:inherit">{online ? "連線中" : "離線模式"}</span>
        </div>
      </header>
      <div class="banner" role="note">
        本服務供防災準備參考，不能取代官方警報與指示。遇緊急狀況請依警報聲、國家級警報與現場引導行動。
        {stale ? " 資料可能過時，請以現場標示與官方公告為準。" : ""}
      </div>
      <main id="main">
        {error ? <p class="card" role="alert">{error}</p> : null}
        {!ready ? (
          <DownloadPanel
            progress={progress}
            onDownload={downloadAll}
            persistState={persistState}
            installEvent={installEvent}
            estimate={estimate}
          />
        ) : null}

        {ready && tab === "map" ? (
          <section>
            <div class="row no-print">
              <button class="primary" onClick={locate}>用我的位置</button>
              <button onClick={() => setPickMode((v) => !v)}>{pickMode ? "取消選點" : "在地圖上選點"}</button>
              <button onClick={() => { location.hash = "#/near"; }}>附近清單</button>
            </div>
            <p class="muted">底圖為官方縣市與鄉鎮界。定位只留在這支手機。{pickMode ? " 請點地圖設定位置。" : ""}{here ? ` 目前位置：${here.label}。` : ""}</p>
            <div class="chips" role="group" aria-label="圖層">
              {LAYERS.map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={!!layerOn[key]}
                    onChange={(e) => setLayerOn({ ...layerOn, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
              {[
                ["debris", "土石流"],
                ["landslide", "大規模崩塌"],
                ["flood350", "淹水 24h 350mm"],
                ["flood650", "淹水 24h 650mm"],
                ["village", "村里界"],
              ].map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={!!layerOn[key]}
                    onChange={(e) => setLayerOn({ ...layerOn, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div id="map" ref={mapNode} role="application" aria-label="離線地圖"></div>
            {selected ? <PlaceCard place={selected} /> : <p class="muted">點地圖上的圓點查看地址、容量與資料來源。</p>}
            <p class="muted">
              縣市界、鄉鎮界、村里界：內政部國土測繪中心，資料集 7442、7441、7438，下載日 {manifest?.generatedAt?.slice(0, 10) || "見清單"}，政府資料開放授權條款第 1 版。
              {layerOn.debris ? " 土石流：農業部，資料集 176526。" : ""}
              {layerOn.landslide ? " 大規模崩塌：農業部，資料集 176528。" : ""}
              {layerOn.flood350 || layerOn.flood650 ? " 淹水潛勢：經濟部水利署，資料集 25766。僅供防災整備，不得作為土地使用管制依據。" : ""}
            </p>
          </section>
        ) : null}

        {ready && tab === "search" ? (
          <section>
            <label class="field">
              搜尋地點或指引
              <input
                value={query}
                onInput={(e) => setQuery(e.target.value)}
                placeholder="例如：防空洞、避難、臺北車站、止血"
                enterkeyhint="search"
              />
            </label>
            <p class="muted">可搜尋名稱、地址、縣市，以及官方手冊逐字內容。</p>
            <div class="stack">
              {results.map((hit) => (
                <button
                  class="result card"
                  key={hit.id}
                  onClick={() => {
                    if (hit.kind === "place") {
                      const rec = findPlace(data, hit.id);
                      setSelected(rec);
                      setHandbookHit(null);
                      location.hash = "#/map";
                    } else if (hit.kind === "guide") {
                      setHandbookHit(null);
                      location.hash = "#/guide";
                    } else if (hit.kind === "handbook") {
                      const page = (data?.["handbook-pages.json"]?.pages || []).find((p) => p.id === hit.id);
                      setHandbookHit(page || { title: hit.title, text: "", sourceTitle: hit.source, page: hit.page });
                    }
                  }}
                >
                  <strong>{hit.title}</strong>
                  <span class="muted">{hit.kind === "place" ? `${hit.county || ""} · ${layerLabel(hit.layer)}` : hit.source}</span>
                </button>
              ))}
            </div>
            {handbookHit ? (
              <article class="card">
                <h2>{handbookHit.title}</h2>
                <p class="quote">{handbookHit.text}</p>
                <p class="muted">來源：{handbookHit.sourceTitle}，第 {handbookHit.page} 頁。文字為官方 PDF 逐字抽出，未改寫。</p>
              </article>
            ) : null}
          </section>
        ) : null}

        {ready && tab === "near" ? (
          <section class="stack">
            <div class="row">
              <button class="primary" onClick={locate}>用我的位置</button>
            </div>
            <label class="field">
              手動選擇縣市
              <select value={manualCounty} onChange={(e) => { setManualCounty(e.target.value); setManualTown(""); }}>
                <option value="">請選擇</option>
                {counties.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label class="field">
              手動選擇鄉鎮市區
              <select value={manualTown} onChange={(e) => setManualTown(e.target.value)} disabled={!manualCounty}>
                <option value="">可略過，改用縣市中心</option>
                {towns.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <button onClick={useManualCenter} disabled={!manualCounty}>以所選行政區中心作為位置</button>
            <label class="field">
              尋找
              <select value={nearType} onChange={(e) => setNearType(e.target.value)}>
                {LAYERS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <p class="muted">{here ? `位置：${here.label}（${here.lat.toFixed(4)}, ${here.lon.toFixed(4)}）` : "尚未設定位置。定位不會送到任何伺服器。"}</p>
            {nearList.map((item) => (
              <article class="card" key={item.id}>
                <strong>{item.name}</strong>
                <div>{formatDistance(item.meters)} · {item.dirLabel}</div>
                <div class="muted">{item.address}</div>
                <PlaceMeta place={item} />
              </article>
            ))}
          </section>
        ) : null}

        {tab === "guide" ? <Guides checks={checks} onCheck={saveChecks} manifest={manifest} handbookRoot={handbookRoot} /> : null}

        {tab === "more" ? (
          <More
            manifest={manifest}
            family={family}
            onFamily={saveFamily}
            theme={theme}
            setTheme={setTheme}
            persistState={persistState}
            installEvent={installEvent}
            onDownload={downloadAll}
            ready={ready}
          />
        ) : null}
      </main>
      <nav class="tabs" aria-label="主要功能">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => { location.hash = "#/" + id; }}>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

function DownloadPanel({ progress, onDownload, persistState, installEvent, estimate }) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <section class="card stack">
      <h2>下載離線資料</h2>
      <p>第一次使用請在有網路時下載全部資料。完成後，飛航模式仍可查地圖、搜尋與指引。</p>
      <p class="muted">儲存狀態：{persistState}</p>
      {estimate ? <p class="muted">{estimate}</p> : null}
      <button class="primary" onClick={onDownload} disabled={!!progress}>下載全部離線資料</button>
      {progress ? (
        <div>
          <div class="progress" aria-hidden="true"><span style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <p>正在下載 {progress.label}（{progress.done}/{progress.total}）</p>
        </div>
      ) : null}
      {installEvent ? <button onClick={() => installEvent.prompt()}>安裝到手機</button> : null}
      {ios ? <p>iPhone：用 Safari 開啟本頁，點分享，再選「加入主畫面」。加入後再開一次，資料比較不容易被系統清除。</p> : <p>Android Chrome：可用瀏覽器選單的「安裝應用程式」或「加到主畫面」。</p>}
    </section>
  );
}

function PlaceCard({ place }) {
  return (
    <article class="card">
      <h2>{place.name}</h2>
      <p>{place.address}</p>
      <PlaceMeta place={place} />
    </article>
  );
}

function PlaceMeta({ place }) {
  const src = place.source || {};
  return (
    <p class="muted">
      {place.capacity ? `容量 ${place.capacity}。` : ""}
      {place.hazards ? `適用：${place.hazards}。` : ""}
      {place.phone ? `電話 ${place.phone}。` : ""}
      {place.coordQuality === "fixed_swapped" ? "座標欄位曾互換，已依臺灣範圍改正。" : ""}
      來源：{src.agency || "見資料清單"}；資料集 {src.datasetId || place.sourceId}；下載日 {src.retrievedAt || "見清單"}；{src.license || ""}
    </p>
  );
}

function Guides({ checks, onCheck, manifest, handbookRoot }) {
  return (
    <section>
      <h2>官方指引摘錄</h2>
      <p class="muted">以下為官方手冊逐字摘錄，不是本庫改寫的建議。手冊授權待查證，請以原 PDF 為準。</p>
      {GUIDES.map((guide) => (
        <article class="card" key={guide.id} id={guide.id}>
          <h3>{guide.title}</h3>
          {guide.sections.map((sec) => (
            <div class="quote" key={sec.heading}>
              <strong>{sec.heading}</strong>
              <p>{sec.quote}</p>
              {sec.note ? <p class="muted">{sec.note}</p> : null}
              <p class="muted">來源：{sec.source}，頁 {sec.page}。<a href={sec.url}>官方頁面</a></p>
            </div>
          ))}
        </article>
      ))}
      <article class="card">
        <h3>避難包檢查清單</h3>
        <p class="muted">項目文字取自《全民國防應變手冊》第 8–9 頁。勾選只存在這支手機。</p>
        {KIT_ITEMS.map((item) => (
          <label class="row" key={item.id}>
            <input
              type="checkbox"
              checked={!!checks[item.id]}
              onChange={(e) => onCheck({ ...checks, [item.id]: e.target.checked })}
            />
            <span>{item.group}：{item.label}</span>
          </label>
        ))}
      </article>
      {manifest?.handbooks?.length ? (
        <article class="card">
          <h3>官方手冊原檔</h3>
          {manifest.handbooks.map((book) => (
            <p key={book.id}>
              <a href={(handbookRoot || "/handbooks/") + book.file} download>{book.title}</a>
              <span class="muted"> — {book.agency}。{book.license}</span>
            </p>
          ))}
        </article>
      ) : null}
    </section>
  );
}

function More({ manifest, family, onFamily, theme, setTheme, persistState, installEvent, onDownload, ready }) {
  const [estimate, setEstimate] = useState("");
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      if (!e) return;
      const used = ((e.usage || 0) / 1048576).toFixed(1);
      const quota = ((e.quota || 0) / 1048576).toFixed(0);
      setEstimate(`已用約 ${used} MB，可用額度約 ${quota} MB`);
    });
  }, [ready]);

  function exportFamily() {
    const blob = new Blob([JSON.stringify(family, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "family-emergency-card.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importFamily(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    onFamily({ ...family, ...parsed });
  }

  async function clearLocal() {
    await idbClear();
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    location.reload();
  }

  return (
    <section class="stack">
      <article class="card stack">
        <h2>家庭緊急卡</h2>
        <p class="muted">只存在這支手機，不會上傳。請另外匯出或列印一份紙本。</p>
        {[
          ["members", "家人"],
          ["meet1", "緊急會合地點一"],
          ["meet2", "緊急會合地點二"],
          ["meet3", "緊急會合地點三"],
          ["contacts", "緊急聯絡人與電話"],
          ["meds", "用藥與血型"],
          ["notes", "其他備註"],
        ].map(([key, label]) => (
          <label class="field" key={key}>
            {label}
            <textarea value={family[key]} onInput={(e) => onFamily({ ...family, [key]: e.target.value })} />
          </label>
        ))}
        <div class="row no-print">
          <button onClick={exportFamily}>匯出 JSON</button>
          <label class="btn">
            匯入 JSON
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importFamily(e.target.files[0])} />
          </label>
          <button onClick={() => window.print()}>列印</button>
        </div>
      </article>

      <article class="card stack no-print">
        <h2>資料與安裝</h2>
        <p>資料版本：{manifest?.version || "尚未下載"}</p>
        <p>產生時間：{manifest?.generatedAt || "—"}</p>
        <p>{estimate}</p>
        <p>儲存狀態：{persistState}</p>
        {manifest ? <p>資料合計約 {(manifest.totalDataBytes / 1048576).toFixed(1)} MB（不含詳細底圖）。</p> : null}
        <button class="primary" onClick={onDownload}>重新下載並核對雜湊</button>
        {installEvent ? <button onClick={() => installEvent.prompt()}>安裝到手機</button> : null}
        <p>iPhone 請用 Safari 的分享選單「加入主畫面」。</p>
        <label class="field">
          外觀
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="system">跟隨系統</option>
            <option value="light">淺色</option>
            <option value="dark">深色</option>
          </select>
        </label>
        <button onClick={clearLocal}>清除本機資料</button>
      </article>

      <article class="card">
        <h2>來源與授權</h2>
        <p>開放資料依政府資料開放授權條款第 1 版使用，並標示原資料提供機關。手冊 PDF 為官方公開檔，授權待查證，本庫提供原檔與逐字摘錄。</p>
        <p>淹水潛勢僅供防災整備，不得作為土地使用管制依據。</p>
        {manifest?.airRaidGaps?.length ? (
          <div>
            <h3>本次未能取得的防空資料</h3>
            <ul>
              {manifest.airRaidGaps.map((g) => <li key={g.datasetId}>{g.county}（{g.datasetId}）：{g.reason}</li>)}
            </ul>
          </div>
        ) : null}
      </article>
    </section>
  );
}

function makeDocs(bundle) {
  const docs = [];
  for (const [key] of LAYERS) {
    for (const rec of bundle[key + ".json"]?.records || []) {
      docs.push({
        id: rec.id,
        kind: "place",
        layer: key,
        title: rec.name,
        text: [rec.name, rec.address, rec.county, rec.town, rec.village, rec.placement].filter(Boolean).join(" "),
        county: rec.county || "",
        lon: rec.lon,
        lat: rec.lat,
      });
    }
  }
  for (const guide of GUIDES) {
    docs.push({
      id: "guide-" + guide.id,
      kind: "guide",
      title: guide.title,
      text: guide.sections.map((s) => s.heading + " " + s.quote).join(" "),
      source: guide.sections[0]?.source || "",
      county: "",
    });
  }
  for (const page of bundle["handbook-pages.json"]?.pages || []) {
    docs.push({
      id: page.id,
      kind: "handbook",
      title: page.title,
      text: page.text,
      source: `${page.sourceTitle} 第 ${page.page} 頁`,
      page: page.page,
      county: "",
    });
  }
  return docs;
}

function findPlace(bundle, id) {
  for (const [key] of LAYERS) {
    const rec = (bundle[key + ".json"]?.records || []).find((r) => r.id === id);
    if (rec) return rec;
  }
  return null;
}

function centroid(geometry) {
  if (!geometry) return null;
  const coords = [];
  const walk = (node) => {
    if (typeof node[0] === "number") coords.push(node);
    else node.forEach(walk);
  };
  walk(geometry.coordinates);
  if (!coords.length) return null;
  const lon = coords.reduce((s, c) => s + c[0], 0) / coords.length;
  const lat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
  return [lon, lat];
}
