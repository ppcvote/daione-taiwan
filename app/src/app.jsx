import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { FamilyPlan } from "./family-plan.jsx";
import { emptyFamily, familyHasContent, familySummary, normalizeFamily } from "./family-plan.js";
import { GUIDES } from "./guides.js";
import { ALERT_CARDS, QUICK_CARDS } from "./cards.js";
import { idbClear, idbDelete, idbGet, idbSet } from "./db.js";
import { TYPE_FILTERS, buildIndex, makeDocs, prefixHits, searchIndex, searchNote } from "./search.js";
import prefixMap from "./prefix-map.json";
import { countyAlerts, floodAlerts, readAlertCache, writeAlertCache } from "./alerts.js";
import { plainLines, speakZhTw, speechAvailable } from "./plain.js";
import { buildCountyPayload, packToBundle, shareJson, verifyPack, wrapPack } from "./share.js";
import { countyAt, formatDistance, geometryContains, nearest, recordsNear, recordsToGeoJSON } from "./geo.js";
import { detectDataRoot, detectHandbookRoot, fetchDataFile, fetchHandbookFile } from "./paths.js";
import { bundleHasCore, corePathForLogical, firstPackBytes, firstPackPaths, formatPackSize, loadLogical, optionalPackPath } from "./download.js";
import { OFFLINE_BASELINE, countVisit, offlineStatus, shouldOfferCountyPack } from "./online.js";
import { ShareScreen } from "./share-screen.jsx";
import { t } from "./i18n.js";
import { CONTENT_LOCALES, contentLocale, coverageReport, extrasFor, officialFor, uiLocale } from "./official-text.js";
import { defaultKit, expiryReminders, kitProgress, migrateKit } from "./kit.js";
import { basemapSource, lightBasemapLayers, loadPmtiles, vectorBasemapSource } from "./basemap.js";
import { WalkScreen } from "./walk-guide.jsx";
import { CheckinScreen } from "./checkin.jsx";
import { PosterScreen } from "./poster.jsx";
import { nearbyForSheet, openPrintSheet, sheetHtml } from "./printsheet.js";
import { EmptyArt, Icon, Wordmark } from "./icons.jsx";
import { clusterImage, ensureMarkerImages } from "./markers.js";
import { travelLine } from "./walk.js";
import { floodAt, floodSummary } from "./flood.js";
import { nearestTsunamiShelters, tsunamiZoneSummary } from "./tsunami.js";
import { nuclearRouteSummary, routesForVillage, villageAt } from "./nuclear-route.js";
import { beyondWalking, scenarioPlaces } from "./places.js";
import { OPEN_KEY, isIos, packWasEvicted, persistExplanation, refreshReminderDue } from "./storage.js";
import { NEED_GROUPS, SCENARIOS, SECONDARY_PLACES, scenarioById, scenarioCard, scenarioSteps } from "./scenarios.js";
import { reviewLabel } from "./review.js";
import { APP_VERSION } from "./version.js";

const TABS = [
  ["home", "tab.home", "home"],
  ["map", "tab.map", "map"],
  ["kit", "tab.kit", "kit"],
  ["more", "tab.more", "more"],
];

function statusLabel(text, ui) {
  if (text === "已可離線") return t("status.offlineReady", ui);
  if (text === "尚未離線") return t("status.notOffline", ui);
  if (text === "線上模式，尚未離線") return t("status.online", ui);
  return text;
}

function reviewText(id, ui) {
  const label = reviewLabel(id);
  return label === "未審閱" ? t("review.unreviewed", ui) : label;
}

function cardTitle(id, fallback, ui) {
  const key = "card." + id;
  const translated = t(key, ui);
  return translated === key ? fallback : translated;
}

function LanguagePicker({ locale, onChange }) {
  const ui = uiLocale(locale);
  return (
    <section class="card lang-picker no-print" aria-label={t("lang.label", ui)}>
      <h2>{t("lang.label", ui)}</h2>
      <p class="muted">{locale === "en" ? t("lang.note", ui) : t("lang.uiChinese", ui)}</p>
      <div class="lang-grid">
        {CONTENT_LOCALES.map((item) => (
          <button
            key={item.id}
            class={locale === item.id ? "primary" : ""}
            aria-pressed={locale === item.id}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function CitedPassage({ locale, quoteKey, text, source, page, url }) {
  const ui = uiLocale(locale);
  const hit = officialFor(locale, quoteKey);
  const shown = hit || { text, source, page, url, language: "zh-Hant" };
  return (
    <div class="quote" lang={hit ? hit.language : "zh-Hant"}>
      {locale !== "zh-TW" && !hit ? <p class="fallback-note">{t("quote.fallback", ui)}</p> : null}
      <p>{shown.text} <span class="muted">{String(shown.page).includes("（") ? shown.page : `（${shown.page}）`}</span></p>
      <p class="muted">{shown.source}{shown.date ? ` · ${shown.date}` : ""} · <a href={shown.url || url}>{t("quote.sourceLink", ui)}</a></p>
    </div>
  );
}

function CompanionQuotes({ locale, cardId }) {
  const ui = uiLocale(locale);
  const rows = extrasFor(locale, cardId);
  if (!rows.length) return null;
  return (
    <div class="stack companion">
      {rows.map((row) => (
        <div class="quote" key={row.url + row.text} lang={row.language}>
          <p class="muted">{t("quote.companion", ui)}</p>
          <p>{row.text}</p>
          <p class="muted">{row.source} · {row.page} · {row.date} · <a href={row.url}>{t("quote.sourceLink", ui)}</a></p>
        </div>
      ))}
    </div>
  );
}

function CoverageTable({ locale }) {
  const ui = uiLocale(locale);
  const report = coverageReport();
  return (
    <div class="stack">
      <h3>{t("coverage.title", ui)}</h3>
      <p class="muted">{t("coverage.note", ui)}</p>
      <ul>
        {CONTENT_LOCALES.map((item) => (
          <li key={item.id}>{item.label}：{report[item.id].translated} / {report[item.id].passages} {t("coverage.line", ui)} {report[item.id].extras} {t("coverage.extras", ui)}</li>
        ))}
      </ul>
    </div>
  );
}

function PrivacyScreen({ locale }) {
  const ui = uiLocale(locale);
  return (
    <section class="stack">
      <h2>{t("privacy.title", ui)}</h2>
      <article class="card stack">
        <p>{t("privacy.p1", ui)}</p>
        <p>{t("privacy.p2", ui)}</p>
        <p>{t("privacy.p3", ui)}</p>
        <p>{t("privacy.p4", ui)}</p>
        <p>{t("privacy.p5", ui)}</p>
        <p>{t("privacy.p6", ui)}</p>
      </article>
    </section>
  );
}

const LAYERS = [
  ["shelters", "避難收容", "#1f7a4d"],
  ["airraid", "防空避難", "#1d5f9a"],
  ["aed", "AED", "#c43c32"],
  ["fire", "消防", "#8a3e08"],
  ["police", "警察", "#4d5964"],
  ["eoc", "應變中心", "#6b4c7a"],
  ["hospitals", "急救醫院", "#b4234a"],
  ["nuclear-assembly", "核安集結點", "#6d4c8a"],
  ["nuclear-shelter", "核安收容", "#5a3d78"],
  ["stations", "車站", "#3d6b5a"],
  ["landmarks", "地標", "#6b5a48"],
  ["supply", "配售站", "#9a4a12"],
  ["water", "供水站", "#0b6874"],
  ["gas", "中油加油站", "#8a6230"],
  ["tsunami-shelters", "適用海嘯的收容處所", "#0e7490"],
];

const LAYER_ICON = {
  shelters: "shelter",
  airraid: "airraid",
  aed: "aed",
  fire: "fire",
  hospitals: "hospital",
  water: "water",
  supply: "supply",
  gas: "supply",
};

const DATA_FILES = [
  "manifest.json",
  "shelters.json",
  "airraid.json",
  "aed.json",
  "fire.json",
  "police.json",
  "eoc.json",
  "hospitals.json",
  "nuclear-assembly.json",
  "nuclear-shelter.json",
  "stations.json",
  "landmarks.json",
  "supply.json",
  "water.json",
  "epz-villages.geojson",
  "boundary-county.geojson",
  "boundary-town.geojson",
  "boundary-village.geojson",
  "debris.geojson",
  "landslide.geojson",
  "flood-24h350.geojson",
  "handbook-pages.json",
  "sources.json",
];

const MAP_FILES = [
  "manifest",
  "shelters.json",
  "airraid.json",
  "aed.json",
  "fire.json",
  "police.json",
  "eoc.json",
  "hospitals.json",
  "nuclear-assembly.json",
  "nuclear-shelter.json",
  "stations.json",
  "landmarks.json",
  "supply.json",
  "water.json",
  "epz-villages.geojson",
  "boundary-county.geojson",
  "sources.json",
];

function splitBundle(bundle) {
  const map = {};
  const rest = {};
  for (const [key, value] of Object.entries(bundle || {})) {
    if (MAP_FILES.includes(key)) map[key] = value;
    else rest[key] = value;
  }
  return { map, rest };
}

const OPTIONAL_KEEP = ["fault-zones.geojson", "gas.json", "flood-24h650.geojson", "tsunami-shelters.json", "nuclear-routes.json"];

let bundleWrite = Promise.resolve();
function withBundleWrite(task) {
  const run = bundleWrite.then(task, task);
  bundleWrite = run.then(() => {}, () => {});
  return run;
}

async function saveSplitBundle(bundle) {
  return withBundleWrite(async () => {
    const previousRest = (await idbGet("bundle-rest")) || {};
    const { map, rest } = splitBundle(bundle);
    for (const key of OPTIONAL_KEEP) {
      if (!rest[key] && previousRest[key]) rest[key] = previousRest[key];
    }
    await idbSet("bundle-map", map);
    await idbSet("bundle-rest", rest);
    await idbDelete("bundle");
    return { map, rest };
  });
}

async function saveOptionalRest(logical, value) {
  return withBundleWrite(async () => {
    const rest = (await idbGet("bundle-rest")) || {};
    rest[logical] = value;
    await idbSet("bundle-rest", rest);
  });
}

const NEAR_KINDS = [
  ["shelters", "避難收容處所"],
  ["airraid", "防空避難"],
  ["aed", "AED"],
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
    alias: rec.al || "",
    hazards: rec.hz || "",
    floor: rec.fl || "",
    placement: rec.pl || "",
    hours: rec.hr || "",
    grade: rec.g || rec.hz || "",
    geocode: rec.gc || "",
    coordQuality: rec.q || "ok",
    sourceId: rec.s,
    source: sources?.[rec.s] || { datasetId: rec.s },
    type: "",
  };
}

function expandBundle(bundle) {
  const sources = bundle["sources.json"] || {};
  for (const key of ["shelters", "airraid", "aed", "fire", "police", "eoc", "hospitals", "nuclear-assembly", "nuclear-shelter", "stations", "landmarks", "supply", "water", "gas", "tsunami-shelters"]) {
    const layer = bundle[key + ".json"];
    if (layer?.records) layer.records = layer.records.map((rec) => expandRecord(rec, sources));
  }
  return bundle;
}

function layerLabel(key) {
  return LAYERS.find(([id]) => id === key)?.[1] || key;
}

function route() {
  const hash = location.hash.replace(/^#\/?/, "") || "home";
  return hash.split("?")[0].split("/")[0] || "home";
}

function routeId() {
  const hash = location.hash.replace(/^#\/?/, "") || "home";
  return hash.split("?")[0].split("/")[1] || "";
}

function greetingNow() {
  const hour = new Date().getHours();
  if (hour < 5) return "夜深了，附近避難處先記著";
  if (hour < 11) return "早安，今天也把平安放在心上";
  if (hour < 17) return "午安，先看一眼附近避難處";
  if (hour < 21) return "傍晚好，回家也記得附近避難處";
  return "晚上好，睡前看一下避難包";
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function layerIcon(key) {
  return LAYER_ICON[key] || "pin";
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function daysSince(iso) {
  if (!iso) return 0;
  return (Date.now() - new Date(iso).getTime()) / 86400000;
}

function describeUpdate(before, after) {
  if (!after?.version) return "";
  if (!before?.version) return `已下載資料 ${after.version}。`;
  const parts = [`資料版本 ${before.version} → ${after.version}`];
  const keys = new Set([...Object.keys(before.layers || {}), ...Object.keys(after.layers || {})]);
  let changed = 0;
  for (const key of keys) {
    const prev = before.layers?.[key]?.count;
    const next = after.layers?.[key]?.count;
    if (prev !== next) {
      const label = LAYERS.find(([id]) => id === key)?.[1] || key;
      parts.push(`${label} ${prev ?? 0} → ${next ?? 0}`);
      changed += 1;
    }
  }
  if (!changed && before.version === after.version) parts.push("各圖層筆數沒有變化");
  return parts.join("；");
}

function formatWhen(value) {
  if (!value) return "尚未下載";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-TW", { hour12: false });
}

function locateMessage(err) {
  if (!err) return "無法取得定位。請改用手動選擇縣市，或在地圖上選點。";
  if (err.code === 1) return "定位權限被拒絕。定位只在這支手機使用，不會上傳。請改用手動位置或地圖選點。";
  if (err.code === 2) return "目前無法定位，可能是定位服務關閉或訊號不足。請改用手動位置或地圖選點。";
  if (err.code === 3) return "定位逾時。請確認定位服務已開啟，或改用手動位置。";
  return "定位失敗。請改用手動選擇縣市，或在地圖上選點。";
}

export function App() {
  const [locale, setLocale] = useState(() => contentLocale(localStorage.getItem("offline-prep-locale") || "zh-TW"));
  const [tab, setTab] = useState(route());
  const [pageId, setPageId] = useState(routeId());
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "system");
  const [largeText, setLargeText] = useState(localStorage.getItem("large-text") === "1");
  const [highContrast, setHighContrast] = useState(localStorage.getItem("high-contrast") === "1");
  const [easyMode, setEasyMode] = useState(localStorage.getItem("easy-mode") === "1");
  const [elderMode, setElderMode] = useState(localStorage.getItem("elder-mode") === "1");
  const [updateDiff, setUpdateDiff] = useState("");
  const [readyInfo, setReadyInfo] = useState(null);
  const [ready, setReady] = useState(false);
  const [manifest, setManifest] = useState(null);
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState(null);
  const [packCounty, setPackCounty] = useState(localStorage.getItem("offline-prep-county") || "");
  const [needCounty, setNeedCounty] = useState(false);
  const [tierState, setTierState] = useState({ first: false, core: false });
  const [bootChecked, setBootChecked] = useState(false);
  const [visitCount, setVisitCount] = useState(0);
  const [nearbyOk, setNearbyOk] = useState(localStorage.getItem("daione-nearby-ok") === "1");
  const [offerDismissed, setOfferDismissed] = useState(localStorage.getItem("daione-offline-offer") === "1");
  const [placeBusy, setPlaceBusy] = useState(false);
  const [MeshScreen, setMeshScreen] = useState(null);
  const downloadLock = useRef(false);
  const placeLock = useRef(false);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");
  const [mapBooting, setMapBooting] = useState(false);
  const [installEvent, setInstallEvent] = useState(null);
  const [persistState, setPersistState] = useState("尚未請求");
  const [persistNote, setPersistNote] = useState(false);
  const [evicted, setEvicted] = useState(false);
  const [refreshDue, setRefreshDue] = useState(false);
  const persistAsked = useRef(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [resultLimit, setResultLimit] = useState(12);
  const [typeFilter, setTypeFilter] = useState("");
  const [queryNote, setQueryNote] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [alertAudio, setAlertAudio] = useState({});
  const [selected, setSelected] = useState(null);
  const [here, setHere] = useState(null);
  const [manualCounty, setManualCounty] = useState("");
  const [manualTown, setManualTown] = useState("");
  const [pickMode, setPickMode] = useState(false);
  const [handbookHit, setHandbookHit] = useState(null);
  const [estimate, setEstimate] = useState("");
  const [locateBusy, setLocateBusy] = useState(false);
  const [locateError, setLocateError] = useState("");
  const [showFallback, setShowFallback] = useState(false);
  const [nearSheet, setNearSheet] = useState(false);
  const [sheetSnap, setSheetSnap] = useState("mid");
  const [toast, setToast] = useState("");
  const [layerPanel, setLayerPanel] = useState(false);
  const [basemapNote, setBasemapNote] = useState("");
  const pickModeRef = useRef(false);
  const hereRef = useRef(null);
  const dataRootRef = useRef("/data/");
  const markerRef = useRef(null);
  const [handbookRoot, setHandbookRoot] = useState("/handbooks/");
  const [nearType, setNearType] = useState("shelters");
  const [kit, setKit] = useState(defaultKit());
  const [family, setFamily] = useState(emptyFamily());
  const indexRef = useRef(null);
  const workerRef = useRef(null);
  const searchToken = useRef(0);
  const queryRef = useRef("");
  const filterRef = useRef("");
  const dataRef = useRef(null);
  const nationwideRef = useRef(new Set());
  const geoCache = useRef(new Map());
  const [indexReady, setIndexReady] = useState(false);
  const mapNode = useRef(null);
  const mapRef = useRef(null);
  const mapLibreRef = useRef(null);
  const [mapNeed, setMapNeed] = useState("shelter");
  const [sheetOpen, setSheetOpen] = useState(true);
  const nearPins = useRef([]);
  const [layerOn, setLayerOn] = useState({
    shelters: false,
    airraid: false,
    aed: false,
    fire: false,
    police: false,
    eoc: false,
    hospitals: false,
    "nuclear-assembly": false,
    "nuclear-shelter": false,
    stations: false,
    landmarks: false,
    supply: false,
    water: false,
    gas: false,
    "tsunami-shelters": false,
    epz: false,
    fault: false,
    debris: false,
    landslide: false,
    flood350: false,
    flood650: false,
    village: false,
  });

  useEffect(() => {
    const onHash = () => {
      setTab(route());
      setPageId(routeId());
    };
    addEventListener("hashchange", onHash);
    if (!location.hash) location.hash = "#/home";
    else if (route() === "near") location.hash = "#/map";
    if (new URLSearchParams(location.search).get("text") === "200") {
      document.documentElement.setAttribute("data-text", "200");
    }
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
    const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#1c1714" : "#f3ede3");
  }, [theme]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-large", largeText || elderMode);
    document.documentElement.toggleAttribute("data-contrast", highContrast);
    localStorage.setItem("large-text", largeText ? "1" : "0");
    localStorage.setItem("high-contrast", highContrast ? "1" : "0");
    localStorage.setItem("easy-mode", easyMode ? "1" : "0");
    localStorage.setItem("elder-mode", elderMode ? "1" : "0");
  }, [largeText, highContrast, easyMode, elderMode]);

  useEffect(() => {
    document.documentElement.lang = locale === "en" ? "en" : locale === "zh-TW" ? "zh-Hant-TW" : locale;
    localStorage.setItem("offline-prep-locale", locale);
  }, [locale]);

  function saveLocale(next) {
    setLocale(contentLocale(next));
  }

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer?.("bg")) return;
    const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    map.setPaintProperty("bg", "background-color", dark ? "#2c261f" : "#e7efe0");
  }, [theme, tab]);

  function guideDocs() {
    return [...GUIDES, ...QUICK_CARDS.map((card) => ({
      id: card.id,
      title: card.title,
      sections: card.steps.map((step) => ({ heading: card.title, quote: step.text, source: step.source })),
    })), ...ALERT_CARDS.map((card) => ({
      id: card.id,
      title: card.title,
      sections: card.sections,
    }))];
  }

  function searchIndexUrls(county) {
    const roots = [...new Set([dataRootRef.current, "/data/", "/__cursor/assets/data/"].filter(Boolean))];
    const files = ["search/core.json.pgz"];
    if (county) files.push(`search/county-${county}.json.pgz`);
    return files.flatMap((file) => roots.map((root) => root + file));
  }

  function scheduleIndex(bundle) {
    const county = packCounty || manualCounty || localStorage.getItem("offline-prep-county") || "";
    const urls = searchIndexUrls(county);
    const docs = bundle && Object.keys(bundle).length ? makeDocs(bundle, guideDocs()) : null;
    try {
      if (!workerRef.current) {
        const worker = new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" });
        workerRef.current = worker;
        worker.onmessage = (event) => {
          if (event.data?.type === "ready") setIndexReady(true);
          if (event.data?.type === "missing" && docs) worker.postMessage({ type: "build", docs });
          if (event.data?.type === "results" && event.data.token === searchToken.current) {
            const next = event.data.results || [];
            const instant = prefixHits(prefixMap, queryRef.current, 12, filterRef.current);
            const ids = new Set(instant.map((hit) => hit.id));
            setResults(next.length ? [...instant, ...next.filter((hit) => !ids.has(hit.id))] : instant);
            setQueryNote(event.data.note || "");
          }
        };
        worker.onerror = () => {
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          if (docs) indexRef.current = buildIndex(docs);
          setIndexReady(true);
        };
      }
      workerRef.current.postMessage({ type: "load", urls, docs });
    } catch {
      if (docs) indexRef.current = buildIndex(docs);
      setIndexReady(true);
    }
  }

  async function hydrateBundle(mapBundle, restBundle) {
    const expandedMap = expandBundle({ ...mapBundle });
    dataRef.current = expandedMap;
    setManifest(expandedMap.manifest);
    setData(expandedMap);
    setReady(true);
    const rest = restBundle || {};
    const full = expandBundle({ ...mapBundle, ...rest });
    dataRef.current = full;
    setData(full);
    scheduleIndex(full);
  }

  useEffect(() => {
    (async () => {
      const hadData = localStorage.getItem("offline-prep-has-data");
      const mapPromise = idbGet("bundle-map");
      const restPromise = idbGet("bundle-rest");
      const legacyPromise = idbGet("bundle");
      let mapBundle = await mapPromise;
      let restBundle = null;
      if (!mapBundle?.manifest) {
        const legacy = await legacyPromise;
        if (legacy?.manifest) {
          const split = splitBundle(legacy);
          mapBundle = split.map;
          restBundle = split.rest;
          saveSplitBundle(legacy).catch(() => {});
        }
      }
      if (packWasEvicted(hadData, mapBundle)) setEvicted(true);
      if (mapBundle?.manifest) {
        setEvicted(false);
        dataRef.current = mapBundle;
        setManifest(mapBundle.manifest);
        setData(mapBundle);
        setReady(true);
        localStorage.setItem("offline-prep-has-data", "1");
        if (!restBundle) restBundle = await restPromise;
        if (bundleHasCore({ ...mapBundle, ...(restBundle || {}) })) {
          setTierState({ first: true, core: true });
        } else {
          setTierState({ first: true, core: false });
        }
        performance.mark("offline-prep-ready");
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        const expandedMap = expandBundle({ ...mapBundle });
        dataRef.current = expandedMap;
        setData(expandedMap);
        if (!restBundle) restBundle = await restPromise;
        const full = expandBundle({ ...mapBundle, ...(restBundle || {}) });
        dataRef.current = full;
        setData(full);
        scheduleIndex(full);
      }
      const savedKit = await idbGet("kit");
      const savedChecks = await idbGet("checks");
      setKit(migrateKit(savedKit, savedChecks));
      const savedFamily = await idbGet("family");
      if (savedFamily) setFamily(normalizeFamily(savedFamily));
      const cache = await caches.open("offline-prep-data");
      const restored = {};
      for (const clip of ALERT_CARDS.flatMap((card) => card.audio || [])) {
        const hit = await cache.match("/" + clip.file);
        if (!hit) continue;
        const buf = await hit.arrayBuffer();
        if (await sha256Hex(buf) === clip.sha256) restored[clip.id] = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
      }
      if (Object.keys(restored).length) setAlertAudio(restored);
      if (navigator.storage?.persisted) {
        const already = await navigator.storage.persisted();
        setPersistState(already ? "已持久保存" : "尚未請求持久保存");
      } else if (!navigator.storage?.persist) {
        setPersistState("這個瀏覽器不提供持久保存");
      }
      const lastOpen = localStorage.getItem(OPEN_KEY);
      if (refreshReminderDue(lastOpen)) setRefreshDue(true);
      localStorage.setItem(OPEN_KEY, new Date().toISOString());
      // Data and handbook roots are resolved only when a screen needs those files.
      refreshEstimate();
      const savedTier = await idbGet("download-state");
      if (savedTier?.coreDone) setTierState({ first: true, core: true });
      setBootChecked(true);
    })().catch((err) => {
      setError(String(err));
      setBootChecked(true);
    });
    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    if (tab === "ready" || tab === "more") refreshEstimate().catch(() => {});
  }, [tab, ready]);

  useEffect(() => {
    if (!bootChecked) return;
    const visits = countVisit(localStorage, sessionStorage);
    setVisitCount(visits);
    if (!ready) scheduleIndex({});
    if (visits >= 2 && navigator.onLine) loadManifestOnly().catch(() => {});
  }, [bootChecked]);

  useEffect(() => {
    if (!bootChecked) return;
    if (tab === "guide" && !handbookRoot) detectHandbookRoot().then(setHandbookRoot).catch(() => {});
    const county = packCounty || manualCounty || localStorage.getItem("offline-prep-county") || "";
    if (tab === "home" && !county) setNeedCounty(true);
    if (!["map", "near", "search", "go", "place", "walk", "poster", "checkin"].includes(tab)) return;
    ensurePlaceData().catch((err) => setError(err.message || String(err)));
    if (tab === "go" && pageId === "typhoon") {
      ensureLogical("flood-24h350.geojson").catch((err) => setError(err.message || String(err)));
    }
  }, [bootChecked, tab, pageId, online, packCounty, manualCounty]);

  useEffect(() => {
    if (tab !== "mesh" || MeshScreen) return;
    import("./mesh-screen.jsx").then((mod) => setMeshScreen(() => mod.MeshScreen)).catch((err) => setError(err.message || String(err)));
  }, [tab, MeshScreen]);

  useEffect(() => {
    pickModeRef.current = pickMode;
  }, [pickMode]);

  useEffect(() => {
    hereRef.current = here;
  }, [here]);

  async function refreshEstimate() {
    const estimated = await navigator.storage?.estimate?.();
    let usedBytes = estimated?.usage || 0;
    if (usedBytes < 2_000_000) {
      let cached = 0;
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) {
          const hit = await cache.match(req);
          if (hit) cached += (await hit.blob()).size;
        }
      }
      if (cached > usedBytes) usedBytes = cached;
    }
    const used = (usedBytes / 1048576).toFixed(1);
    const quota = ((estimated?.quota || 0) / 1048576).toFixed(0);
    setEstimate(estimated ? `已用約 ${used} MB，可用額度約 ${quota} MB` : `已用約 ${used} MB`);
  }

  async function requestPersist() {
    setPersistNote(true);
    if (!navigator.storage?.persist) {
      setPersistState("這個瀏覽器不提供持久保存");
      return;
    }
    const ok = await navigator.storage.persist();
    setPersistState(ok ? "已持久保存" : "瀏覽器尚未允許持久保存，請加入主畫面並定期開啟");
  }

  function askPersistAfterSave() {
    if (persistAsked.current) return;
    persistAsked.current = true;
    requestPersist().catch(() => {});
  }

  async function downloadAll(choice = {}) {
    if (downloadLock.current) return;
    downloadLock.current = true;
    setError("");
    setUpdateDiff("");
    const before = dataRef.current?.manifest || manifest;
    const started = performance.now();
    setProgress({ done: 0, total: 1, label: "讀取清單", tier: choice.resumeCore ? "core" : "first" });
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
      let county = choice.county || packCounty || manualCounty || localStorage.getItem("offline-prep-county") || "";
      let fallback = !!choice.fallback;
      if (choice.resumeCore && (county || fallback)) {
        // First pack is already on this phone. Continue with the nationwide core.
      } else if (!county && !fallback && man.tiers?.first?.boundary) {
        setProgress({ done: 0, total: 1, label: "縣市界", tier: "first" });
        loaded["boundary-county.geojson"] = await loadLogical(dataRoot, man.tiers.first.boundary, man, cache);
        const located = await new Promise((resolve) => {
          if (!navigator.geolocation) {
            resolve(null);
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve(pos),
            () => resolve(null),
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
          );
        });
        if (located) {
          county = countyAt(loaded["boundary-county.geojson"], located.coords.longitude, located.coords.latitude) || "";
          if (county) {
            setManualCounty(county);
            setPackCounty(county);
            localStorage.setItem("offline-prep-county", county);
            setHere({ lat: located.coords.latitude, lon: located.coords.longitude, label: county });
          }
        }
        if (!county) {
          setNeedCounty(true);
          setProgress(null);
          await idbSet("download-state", { county: "", fallback: false, firstDone: false, coreDone: false });
          return;
        }
      }
      if (county) {
        setPackCounty(county);
        localStorage.setItem("offline-prep-county", county);
      }
      let done = 0;
      if (!choice.resumeCore) {
        const firstPaths = firstPackPaths(man, county, fallback || !county);
        for (const path of firstPaths) {
          const entry = (man.packFiles || []).find((item) => item.path === path);
          if (!entry) throw new Error("資料清單缺少首次包：" + path);
          setProgress({ done, total: firstPaths.length, label: entry.logical || path, tier: "first" });
          loaded[entry.logical] = await loadLogical(dataRoot, path, man, cache);
          done += 1;
        }
        const savedFirst = await saveSplitBundle(loaded);
        await hydrateBundle(savedFirst.map, savedFirst.rest);
        localStorage.setItem("offline-prep-has-data", "1");
        setEvicted(false);
        askPersistAfterSave();
        localStorage.setItem("offline-prep-first-ms", String(Math.round(performance.now() - started)));
        await idbSet("download-state", { county, fallback, firstDone: true, coreDone: false });
        setNeedCounty(false);
        setTierState({ first: true, core: false });
        if (choice.firstOnly) {
          setProgress(null);
          return;
        }
      } else {
        const existingMap = (await idbGet("bundle-map")) || {};
        const existingRest = (await idbGet("bundle-rest")) || {};
        Object.assign(loaded, existingMap, existingRest, { manifest: man });
      }

      const corePaths = man.tiers?.core?.files || [];
      done = 0;
      for (const path of corePaths) {
        const entry = (man.packFiles || []).find((item) => item.path === path);
        if (!entry) throw new Error("資料清單缺少核心包：" + path);
        setProgress({ done, total: corePaths.length, label: entry.logical || path, tier: "core" });
        loaded[entry.logical] = await loadLogical(dataRoot, path, man, cache);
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
      const previousRest = (await idbGet("bundle-rest")) || {};
      if (previousRest["fault-zones.geojson"] && !loaded["fault-zones.geojson"]) {
        loaded["fault-zones.geojson"] = previousRest["fault-zones.geojson"];
      }
      if (previousRest["gas.json"] && !loaded["gas.json"]) {
        loaded["gas.json"] = previousRest["gas.json"];
      }
      if (previousRest["flood-24h650.geojson"] && !loaded["flood-24h650.geojson"]) {
        loaded["flood-24h650.geojson"] = previousRest["flood-24h650.geojson"];
      }
      if (previousRest["tsunami-shelters.json"] && !loaded["tsunami-shelters.json"]) {
        loaded["tsunami-shelters.json"] = previousRest["tsunami-shelters.json"];
      }
      if (previousRest["nuclear-routes.json"] && !loaded["nuclear-routes.json"]) {
        loaded["nuclear-routes.json"] = previousRest["nuclear-routes.json"];
      }
      localStorage.setItem("offline-prep-updated-at", new Date().toISOString());
      setUpdateDiff(describeUpdate(before, man));
      const savedCore = await saveSplitBundle(loaded);
      await hydrateBundle(savedCore.map, savedCore.rest);
      localStorage.setItem("offline-prep-has-data", "1");
      setEvicted(false);
      askPersistAfterSave();
      await idbSet("download-state", { county, fallback, firstDone: true, coreDone: true });
      setTierState({ first: true, core: true });
      await refreshEstimate();
      setProgress(null);
    } catch (err) {
      setProgress(null);
      setError(err.message || String(err));
    } finally {
      downloadLock.current = false;
    }
  }

  async function loadManifestOnly() {
    if (manifest?.packFiles) return manifest;
    const cache = await caches.open("offline-prep-data");
    const dataRoot = await detectDataRoot();
    dataRootRef.current = dataRoot;
    const cached = await cache.match(dataRoot + "manifest.json");
    let man;
    if (cached) man = await cached.clone().json();
    else {
      const res = await fetchDataFile(dataRoot, "manifest.json");
      if (!res.ok) throw new Error("無法讀取資料清單");
      const buf = await res.arrayBuffer();
      man = JSON.parse(new TextDecoder().decode(buf));
      await cache.put(dataRoot + "manifest.json", new Response(buf, { headers: { "Content-Type": "application/json" } }));
    }
    setManifest(man);
    return man;
  }

  async function mergeLoaded(partial) {
    const mapBundle = { ...((await idbGet("bundle-map")) || {}), ...splitBundle(partial).map };
    const restBundle = { ...((await idbGet("bundle-rest")) || {}), ...splitBundle(partial).rest };
    const full = { ...mapBundle, ...restBundle };
    const saved = await saveSplitBundle(full);
    await hydrateBundle(saved.map, saved.rest);
    localStorage.setItem("offline-prep-has-data", "1");
    return full;
  }

  async function ensureLogical(logical) {
    if (dataRef.current?.[logical]) return;
    if (!navigator.onLine) return;
    const man = await loadManifestOnly();
    const path = corePathForLogical(man, logical);
    if (!path) return;
    const cache = await caches.open("offline-prep-data");
    const value = await loadLogical(dataRootRef.current, path, man, cache);
    await mergeLoaded({ manifest: man, [logical]: value });
  }

  async function ensureNationwide(logical) {
    if (!navigator.onLine) return;
    if (nationwideRef.current.has(logical)) return;
    const man = dataRef.current?.manifest || await loadManifestOnly();
    const path = corePathForLogical(man, logical);
    if (!path) return;
    const cache = await caches.open("offline-prep-data");
    const value = await loadLogical(dataRootRef.current || await detectDataRoot(), path, man, cache);
    nationwideRef.current.add(logical);
    const current = dataRef.current?.[logical]?.records?.length || 0;
    const next = value?.records?.length || 0;
    if (next > current) await mergeLoaded({ manifest: man, [logical]: value });
  }

  async function ensureNearbyCore() {
    if (!navigator.onLine) return;
    for (const logical of ["airraid.json", "shelters.json"]) {
      await ensureNationwide(logical);
    }
  }

  async function ensurePlaceData(choice = {}) {
    if (placeLock.current || downloadLock.current) return;
    const countyHint = choice.county || packCounty || manualCounty || localStorage.getItem("offline-prep-county") || "";
    if (dataRef.current?.["shelters.json"] && dataRef.current?.["airraid.json"]) {
      if ((tab === "search" || tab === "go" || tab === "map" || tab === "near") && navigator.onLine) {
        placeLock.current = true;
        setPlaceBusy(true);
        try {
          await ensureNearbyCore();
          if (tab === "search" || tab === "go" || tab === "poster") {
            for (const logical of ["hospitals.json", "aed.json", "fire.json", "handbook-pages.json", "water.json", "supply.json", "police.json"]) {
              await ensureLogical(logical);
            }
          }
        } finally {
          placeLock.current = false;
          setPlaceBusy(false);
        }
      }
      return;
    }
    if (!navigator.onLine) {
      if (!ready) setError("");
      return;
    }
    placeLock.current = true;
    setPlaceBusy(true);
    try {
      const man = await loadManifestOnly();
      const cache = await caches.open("offline-prep-data");
      const dataRoot = dataRootRef.current;
      const loaded = { manifest: man };
      if (!dataRef.current?.["boundary-county.geojson"] && man.tiers?.first?.boundary) {
        loaded["boundary-county.geojson"] = await loadLogical(dataRoot, man.tiers.first.boundary, man, cache);
      }
      let county = countyHint;
      const boundary = loaded["boundary-county.geojson"] || dataRef.current?.["boundary-county.geojson"];
      if (!county && boundary && navigator.geolocation) {
        const located = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve(pos),
            () => resolve(null),
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
          );
        });
        if (located) {
          county = countyAt(boundary, located.coords.longitude, located.coords.latitude) || "";
          if (county) {
            setManualCounty(county);
            setHere({ lat: located.coords.latitude, lon: located.coords.longitude, label: county });
          }
        }
      }
      if (!county && !choice.fallback) {
        if (Object.keys(loaded).length > 1) await mergeLoaded(loaded);
        setNeedCounty(true);
        return;
      }
      const paths = firstPackPaths(man, county, !!choice.fallback || !county);
      for (const path of paths) {
        const entry = (man.packFiles || []).find((item) => item.path === path);
        if (!entry) throw new Error("資料清單缺少縣市包：" + path);
        loaded[entry.logical] = await loadLogical(dataRoot, path, man, cache);
      }
      if (county) {
        setPackCounty(county);
        localStorage.setItem("offline-prep-county", county);
      }
      await mergeLoaded(loaded);
      await idbSet("download-state", { county, fallback: !!choice.fallback, firstDone: true, coreDone: !!tierState.core });
      setNeedCounty(false);
      setTierState((prev) => ({ first: true, core: prev.core }));
      setNearbyOk(true);
      localStorage.setItem("daione-nearby-ok", "1");
      if (navigator.onLine) await ensureNearbyCore();
      if ((tab === "search" || tab === "go" || tab === "poster") && navigator.onLine) {
        for (const logical of ["hospitals.json", "aed.json", "fire.json", "handbook-pages.json", "water.json", "supply.json", "police.json"]) {
          await ensureLogical(logical);
        }
      }
    } finally {
      placeLock.current = false;
      setPlaceBusy(false);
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

  const hereCounty = useMemo(() => {
    if (!here || !data) return "";
    return countyAt(data["boundary-county.geojson"], here.lon, here.lat) || manualCounty;
  }, [here, data, manualCounty]);

  useEffect(() => {
    if (tab !== "search") return;
    scheduleIndex(dataRef.current || {});
  }, [tab, packCounty, manualCounty]);

  useEffect(() => {
    if (tab !== "search") return;
    queryRef.current = query;
    filterRef.current = typeFilter;
    const instant = prefixHits(prefixMap, query, 12, typeFilter);
    if (instant.length) {
      setResults(instant);
      setQueryNote(searchNote(query));
    } else if (!query.trim()) {
      setResults([]);
      setQueryNote("");
    }
    if (!indexReady || !query.trim()) return undefined;
    const timer = setTimeout(() => {
      if (workerRef.current) {
        const token = searchToken.current + 1;
        searchToken.current = token;
        workerRef.current.postMessage({ type: "search", token, query, layer: typeFilter });
        return;
      }
      setResults(searchIndex(indexRef.current, query, 40, { layer: typeFilter }));
      setQueryNote(searchNote(query));
    }, instant.length ? 180 : 120);
    return () => clearTimeout(timer);
  }, [query, tab, indexReady, typeFilter]);

  function visibleRecords(key, bundle = dataRef.current || data) {
    const records = bundle?.[key + ".json"]?.records || [];
    if (!here) return records;
    const near = recordsNear(records, here, hereCounty, key === "airraid" ? 20000 : 30000);
    if (near.length) return near;
    return records.filter((rec) => Number.isFinite(rec.lat) && Number.isFinite(rec.lon));
  }

  function geoFor(key, records) {
    const hit = geoCache.current.get(key);
    if (hit?.records === records) return hit.geo;
    const geo = recordsToGeoJSON(records);
    geoCache.current.set(key, { records, geo });
    return geo;
  }

  async function loadMapLibreModule() {
    if (mapLibreRef.current) return mapLibreRef.current;
    await import("maplibre-gl/dist/maplibre-gl.css");
    const mod = await import("maplibre-gl");
    mapLibreRef.current = mod.default;
    return mapLibreRef.current;
  }

  useEffect(() => {
    const canBootMap = true;
    if (tab !== "map") {
      mapRef.current?.remove();
      mapRef.current = null;
      setMapBooting(false);
      return;
    }
    if (mapRef.current) {
      mapRef.current.resize();
      if (ready) mapRef.current.__paintLayers?.();
      return;
    }
    if (!canBootMap || !mapNode.current) return;
    let cancelled = false;
    let map;
    setMapBooting(true);
    (async () => {
    try {
    const maplibregl = await loadMapLibreModule();
    if (cancelled || !mapNode.current || mapRef.current) return;
    try {
      map = new maplibregl.Map({
        container: mapNode.current,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: "bg", type: "background", paint: { "background-color": document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) ? "#2c261f" : "#e7efe0" } }],
        },
        center: [120.96, 23.7],
        zoom: 8,
        minZoom: 6.5,
        maxZoom: 16,
        clickTolerance: 16,
        localIdeographFontFamily: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
        attributionControl: false,
      });
    } catch (err) {
      setMapError("此地圖需要 WebGL。請改用清單與附近搜尋。");
      setMapBooting(false);
      return;
    }
    mapLibreRef.current = maplibregl;
    performance.mark("offline-prep-map-created");
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const paintLayers = () => {
      if (!dataRef.current?.["shelters.json"] || map.getSource("county")) return;
      performance.mark("offline-prep-map-load");
      const bundle = dataRef.current || data;
      const addLine = (id, file, color, width) => {
        const geo = bundle?.[file] || dataRef.current?.[file];
        if (!geo || map.getSource(id)) return;
        map.addSource(id, { type: "geojson", data: geo });
        map.addLayer({
          id,
          type: "line",
          source: id,
          paint: { "line-color": color, "line-width": width },
        });
      };
      addLine("county", "boundary-county.geojson", "#6b5344", 1.8);
      ensureMarkerImages(map, LAYERS);
      if (!map.__clusterImages) {
        map.__clusterImages = true;
        map.on("styleimagemissing", (event) => {
          const id = event.id || "";
          if (!id.startsWith("cl-") || map.hasImage(id)) return;
          const split = id.lastIndexOf("-");
          const key = id.slice(3, split);
          const count = Number(id.slice(split + 1)) || 0;
          map.addImage(id, clusterImage(count, "#6b5344"), { pixelRatio: 2 });
        });
      }
      const addPointLayer = (key) => {
        if (map.getSource(key)) return;
        const color = LAYERS.find(([id]) => id === key)?.[2] || "#1d5f9a";
        map.addSource(key, {
          type: "geojson",
          data: geoFor(key, visibleRecords(key, dataRef.current || bundle)),
          cluster: true,
          clusterRadius: 56,
          clusterMaxZoom: 12,
        });
        map.addLayer({
          id: key + "-cluster",
          type: "symbol",
          source: key,
          filter: ["has", "point_count"],
          maxzoom: 12.5,
          layout: {
            visibility: "visible",
            "icon-image": ["concat", "cl-", key, "-", ["to-string", ["get", "point_count"]]],
            "icon-allow-overlap": true,
            "icon-size": 0.62,
          },
        });
        map.addLayer({
          id: key,
          type: "symbol",
          source: key,
          filter: ["!", ["has", "point_count"]],
          layout: {
            visibility: "visible",
            "icon-image": "mk-" + key,
            "icon-allow-overlap": true,
            "icon-size": key === "airraid" ? 0.62 : 0.78,
          },
        });
        map.on("click", key + "-cluster", (e) => {
          const feature = e.features?.[0];
          const clusterId = feature?.properties?.cluster_id;
          const source = map.getSource(key);
          if (!feature || clusterId == null || !source?.getClusterExpansionZoom) return;
          source.getClusterExpansionZoom(clusterId).then((zoom) => {
            map.easeTo({ center: feature.geometry.coordinates, zoom: Math.max(zoom, map.getZoom() + 1) });
          }).catch(() => {});
        });
        map.on("click", key, (e) => {
          if (pickModeRef.current) return;
          const id = e.features?.[0]?.properties?.id;
          const found = (dataRef.current?.[key + ".json"]?.records || []).find((r) => r.id === id);
          const rec = found ? { ...expandRecord(found, dataRef.current?.["sources.json"]), type: key } : null;
          if (rec) {
            setSelected(rec);
            location.hash = "#/place/" + rec.id;
          }
        });
      };
      if (mapNode.current) mapNode.current.dataset.pointsReady = "1";
      performance.mark("offline-prep-points");
      performance.mark("offline-prep-airraid");
      for (const [key] of LAYERS) {
        if (layerOn[key]) addPointLayer(key);
      }
      map.__addPointLayer = addPointLayer;
      map.on("click", (e) => {
        if (!pickModeRef.current) return;
        applyHere({ lat: e.lngLat.lat, lon: e.lngLat.lng, label: "地圖選點" }, { zoom: 15 });
        setPickMode(false);
      });
      if (hereRef.current) {
        placeMarker(map, hereRef.current);
        map.jumpTo({ center: [hereRef.current.lon, hereRef.current.lat], zoom: 15 });
      }
      requestAnimationFrame(() => {
        addLine("town", "boundary-town.geojson", "#6d847a", 0.7);
      });
      restoreBasemap(map).catch(() => {});
    };
    map.__paintLayers = paintLayers;
    map.on("load", () => {
      performance.mark("offline-prep-map-style");
      paintLayers();
    });
    mapRef.current = map;
    setMapBooting(false);
    } catch (err) {
      if (!cancelled) setMapError("地圖程式這次沒有載入。請改用清單與附近搜尋。");
      setMapBooting(false);
    }
    })();
    return () => { cancelled = true; setMapBooting(false); };
  }, [tab, ready]);

  useEffect(() => () => {
    markerRef.current?.remove();
    markerRef.current = null;
    mapRef.current?.remove();
    mapRef.current = null;
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data || !map || !map.isStyleLoaded() || map.getSource("shelters")) return;
    map.__paintLayers?.();
  }, [ready, data, tab]);

  useEffect(() => {
    const map = mapRef.current;
    const towns = data?.["boundary-town.geojson"];
    if (!map || !towns || !map.isStyleLoaded() || map.getSource("town")) return;
    map.addSource("town", { type: "geojson", data: towns });
    map.addLayer({
      id: "town",
      type: "line",
      source: "town",
      paint: { "line-color": "#a89078", "line-width": 0.7 },
    });
  }, [data, tab, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    for (const key of Object.keys(layerOn)) {
      if (layerOn[key] && LAYERS.some(([id]) => id === key) && !map.getSource(key)) {
        map.__addPointLayer?.(key);
      }
      for (const id of [key, key + "-cluster"]) {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layerOn[key] ? "visible" : "none");
      }
    }
    if (layerOn.village) ensureVillage(map);
    if (layerOn.debris || layerOn.landslide || layerOn.flood350 || layerOn.flood650 || layerOn.epz || layerOn.fault) ensureHazards(map);
    for (const id of ["village", "debris", "landslide", "flood350", "flood650", "epz", "fault"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layerOn[id] ? "visible" : "none");
    }
  }, [layerOn, tab, ready, data]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !data || !map.isStyleLoaded()) return;
    for (const [key] of LAYERS) {
      const source = map.getSource(key);
      if (source?.setData) source.setData(geoFor(key, visibleRecords(key)));
      else if (layerOn[key]) map.__addPointLayer?.(key);
    }
    if (here) placeMarker(map, here);
  }, [here, hereCounty, data]);

  function ensureVillage(map) {
    if (map.getSource("village") || !data?.["boundary-village.geojson"]) return;
    map.addSource("village", { type: "geojson", data: data["boundary-village.geojson"] });
    map.addLayer({
      id: "village",
      type: "line",
      source: "village",
      paint: { "line-color": "#b7a48e", "line-width": 0.5 },
    });
  }

  function ensureHazards(map) {
    const fills = [
      ["debris", "debris.geojson", "#a16207"],
      ["landslide", "landslide.geojson", "#9f1239"],
      ["flood350", "flood-24h350.geojson", "#0369a1"],
      ["flood650", "flood-24h650.geojson", "#1e3a8a"],
      ["epz", "epz-villages.geojson", "#7c3aed"],
      ["fault", "fault-zones.geojson", "#9a3412"],
    ];
    for (const [id, file, color] of fills) {
      if (map.getSource(id) || !data?.[file]) continue;
      map.addSource(id, { type: "geojson", data: data[file] });
      map.addLayer({
        id,
        type: "fill",
        source: id,
        layout: { visibility: "none" },
        paint: { "fill-color": color, "fill-opacity": 0.28 },
      });
    }
  }

  function placeMarker(map, point) {
    markerRef.current?.remove();
    const el = document.createElement("div");
    el.className = "here-marker";
    el.setAttribute("aria-label", "目前位置");
    const maplibregl = mapLibreRef.current;
    if (!maplibregl) return;
    markerRef.current = new maplibregl.Marker({ element: el }).setLngLat([point.lon, point.lat]).addTo(map);
  }

  function applyHere(next, { zoom = 15 } = {}) {
    setHere(next);
    setLocateError("");
    setShowFallback(false);
    setNearSheet(true);
    setSheetSnap("mid");
    setSelected(null);
    const map = mapRef.current;
    if (map) {
      placeMarker(map, next);
      map.flyTo({ center: [next.lon, next.lat], zoom, essential: true });
    }
  }

  function locate() {
    setError("");
    if (!navigator.geolocation) {
      setLocateError("此裝置無法定位，請改用手動選擇縣市或在地圖上選點。");
      setShowFallback(true);
      return;
    }
    setLocateBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocateBusy(false);
        applyHere(
          { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "目前定位" },
          { zoom: 15 },
        );
      },
      (err) => {
        setLocateBusy(false);
        setLocateError(locateMessage(err));
        setShowFallback(true);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 },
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
    applyHere({ lat: center[1], lon: center[0], label }, { zoom: townFeat ? 13 : 11 });
  }

  async function fetchBasemapFile(path, expected) {
    const root = dataRootRef.current || (await detectDataRoot());
    dataRootRef.current = root;
    const cache = await caches.open("offline-prep-data");
    const cached = await cache.match(root + path);
    const res = cached || (await fetchDataFile(root, path));
    if (!res.ok) throw new Error("無法下載底圖：" + path);
    const buf = await res.arrayBuffer();
    if (expected?.sha256) {
      const hex = await sha256Hex(buf);
      if (hex !== expected.sha256) throw new Error("底圖雜湊不符：" + path);
    }
    if (!cached) {
      await cache.put(root + path, new Response(buf, { headers: { "Content-Type": "application/octet-stream" } }));
    }
    return buf;
  }

  async function restoreBasemap(map) {
    const info = manifest?.basemap;
    if (!info) return;
    const cache = await caches.open("offline-prep-data");
    const root = dataRootRef.current;
    if (info.light?.path) {
      const lightHit = await cache.match(root + info.light.path);
      if (lightHit) await addLightBasemap(map, await lightHit.arrayBuffer(), info.light);
    }
    const overviewHit = await cache.match(root + info.overview.path);
    if (!overviewHit) return;
    await addBasemapLayer(map, "overview", await overviewHit.arrayBuffer(), info.overview);
    const county = hereCounty || manualCounty;
    const pack = (info.counties || []).find((c) => c.county === county);
    if (!pack) return;
    const countyHit = await cache.match(root + pack.path);
    if (countyHit) await addBasemapLayer(map, "county-base", await countyHit.arrayBuffer(), pack);
  }

  async function addBasemapLayer(map, id, buffer, meta) {
    const header = await loadPmtiles(id, buffer);
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
    map.addSource(id, basemapSource(id, header));
    const before = map.getLayer("county") ? "county" : undefined;
    map.addLayer({ id, type: "raster", source: id, paint: { "raster-opacity": 0.92 } }, before);
    if (meta?.maxzoom) map.setMaxZoom(Math.max(16, meta.maxzoom + 1));
  }

  async function addLightBasemap(map, buffer, meta) {
    const header = await loadPmtiles("light-base", buffer);
    for (const layer of lightBasemapLayers("light-base")) {
      if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    }
    if (map.getSource("light-base")) map.removeSource("light-base");
    map.addSource("light-base", vectorBasemapSource("light-base", header));
    const before = map.getLayer("county") ? "county" : undefined;
    for (const layer of lightBasemapLayers("light-base")) map.addLayer(layer, before);
    if (meta?.maxzoom) map.setMaxZoom(Math.max(16, meta.maxzoom + 1));
  }

  async function loadOptionalLayer(logical, failMessage) {
    const cache = await caches.open("offline-prep-data");
    const dataRoot = dataRootRef.current || await detectDataRoot();
    const man = manifest || dataRef.current?.manifest;
    const packPath = optionalPackPath(man, logical);
    if (packPath) return loadLogical(dataRoot, packPath, man, cache);
    const res = await fetchDataFile(dataRoot, logical);
    if (!res.ok) throw new Error(failMessage);
    const buf = await res.arrayBuffer();
    const expected = (man?.files || []).find((f) => f.path === logical);
    if (expected && (await sha256Hex(buf)) !== expected.sha256) throw new Error(failMessage + "雜湊不符");
    await cache.put(dataRoot + logical, new Response(buf));
    return JSON.parse(new TextDecoder().decode(buf));
  }

  async function downloadGas() {
    setError("");
    try {
      const parsed = await loadOptionalLayer("gas.json", "無法下載中油加油站資料");
      await saveOptionalRest("gas.json", parsed);
      const next = expandBundle({ ...(dataRef.current || data || {}), "gas.json": parsed });
      dataRef.current = next;
      setData(next);
      scheduleIndex(next);
    } catch (err) {
      setError(err.message || String(err));
    }
  }

  async function downloadFlood650() {
    setError("");
    try {
      const geo = await loadOptionalLayer("flood-24h650.geojson", "無法下載淹水 650 毫米圖層");
      await saveOptionalRest("flood-24h650.geojson", geo);
      const next = { ...(dataRef.current || data || {}), "flood-24h650.geojson": geo };
      dataRef.current = next;
      setData(next);
    } catch (err) {
      setError(err.message || String(err));
    }
  }

  async function downloadOptionalJson(logical, failMessage) {
    setError("");
    try {
      const parsed = await loadOptionalLayer(logical, failMessage);
      await saveOptionalRest(logical, parsed);
      const next = expandBundle({ ...(dataRef.current || data || {}), [logical]: parsed });
      dataRef.current = next;
      setData(next);
      scheduleIndex(next);
    } catch (err) {
      setError(err.message || String(err));
    }
  }

  async function downloadTsunamiShelters() {
    await downloadOptionalJson("tsunami-shelters.json", "無法下載適用海嘯的收容處所");
  }

  async function downloadNuclearRoutes() {
    await downloadOptionalJson("nuclear-routes.json", "無法下載核安疏散文字");
  }

  async function downloadFaults() {
    setError("");
    try {
      const geo = await loadOptionalLayer("fault-zones.geojson", "無法下載斷層敏感區圖層");
      await saveOptionalRest("fault-zones.geojson", geo);
      const next = { ...(dataRef.current || data || {}), "fault-zones.geojson": geo };
      dataRef.current = next;
      setData(next);
      setLayerOn((prev) => ({ ...prev, fault: true }));
    } catch (err) {
      setError(err.message || String(err));
    }
  }

  async function downloadBasemap() {
    const info = manifest?.basemap;
    if (!info) {
      setBasemapNote("這次資料包沒有離線底圖。");
      return;
    }
    const county = hereCounty || manualCounty;
    const pack = (info.counties || []).find((c) => c.county === county);
    if (!pack) {
      setBasemapNote("請先定位，或手動選擇縣市，再下載該縣市底圖。");
      setShowFallback(true);
      return;
    }
    setBasemapNote("正在下載離線底圖…");
    try {
      const overview = await fetchBasemapFile(info.overview.path, info.overview);
      const countyBuf = await fetchBasemapFile(pack.path, pack);
      const map = mapRef.current;
      if (map?.isStyleLoaded()) {
        await addBasemapLayer(map, "overview", overview, info.overview);
        await addBasemapLayer(map, "county-base", countyBuf, pack);
      }
      setBasemapNote(`已保存 ${county} 道路與地名底圖，可離線使用。來源：內政部國土測繪中心，資料集 33384。`);
    } catch (err) {
      setBasemapNote(err.message || String(err));
    }
  }

  async function downloadLightBasemap() {
    const light = manifest?.basemap?.light;
    if (!light?.path) {
      setBasemapNote("這次資料包沒有全國輕量底圖。");
      return;
    }
    setBasemapNote("正在下載全國輕量底圖…");
    try {
      const buffer = await fetchBasemapFile(light.path, light);
      setBasemapNote("已保存全國輕量底圖。這份只有國道、省道和行政區界，沒有巷弄。詳細道路仍用縣市底圖。");
      const map = mapRef.current;
      if (map?.isStyleLoaded()) await addLightBasemap(map, buffer, light);
    } catch (err) {
      setBasemapNote(err.message || String(err));
    }
  }

  const nearGroups = useMemo(() => {
    if (!here || !data) return [];
    const kinds = [...NEAR_KINDS, ["hospitals", "急救責任醫院"], ["supply", "配售站"], ["water", "供水站"]];
    if (data["gas.json"]?.records?.length) kinds.push(["gas", "中油加油站"]);
    const epzHit = (data["epz-villages.geojson"]?.features || []).some((feat) => geometryContains(feat.geometry, here.lon, here.lat));
    const nuclearNear = nearest(data["nuclear-assembly.json"]?.records || [], here.lat, here.lon, 1)[0];
    if (epzHit || (nuclearNear && nuclearNear.meters <= 20000)) {
      kinds.push(["nuclear-assembly", "核安集結點"], ["nuclear-shelter", "核安收容處所"]);
    }
    return kinds.map(([key, label]) => ({
      key,
      label,
      items: nearest(data[key + ".json"]?.records || [], here.lat, here.lon, 5),
    }));
  }, [here, data]);

  const nearList = useMemo(() => {
    if (!here || !data) return [];
    const records = data[nearType + ".json"]?.records || [];
    return nearest(records, here.lat, here.lon, 15);
  }, [here, data, nearType]);

  const needPlaces = useMemo(() => {
    if (!here || !data) return [];
    if (mapNeed === "aed") {
      return nearest(data["aed.json"]?.records || [], here.lat, here.lon, 5).map((item) => ({ ...item, type: "aed" }));
    }
    const group = NEED_GROUPS[mapNeed] || NEED_GROUPS.shelter;
    const rows = [];
    for (const [key] of group.layers) {
      for (const item of nearest(data[key + ".json"]?.records || [], here.lat, here.lon, 6)) {
        rows.push({ ...item, type: key });
      }
    }
    return rows.sort((a, b) => a.meters - b.meters).slice(0, 5);
  }, [here, data, mapNeed]);

  useEffect(() => {
    const map = mapRef.current;
    nearPins.current.forEach((pin) => pin.remove());
    nearPins.current = [];
    if (!map || tab !== "map" || !here) return;
    needPlaces.slice(0, 3).forEach((item, index) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "near-pin";
      el.textContent = String(index + 1);
      el.setAttribute("aria-label", `${index + 1} ${item.name}`);
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        setSelected(item);
        location.hash = "#/place/" + item.id;
      });
      const maplibregl = mapLibreRef.current;
      if (!maplibregl) return;
      nearPins.current.push(new maplibregl.Marker({ element: el }).setLngLat([item.lon, item.lat]).addTo(map));
    });
  }, [needPlaces, here, tab, ready, data]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !here || tab !== "map" || !needPlaces.length) return;
    const maplibregl = mapLibreRef.current;
    if (!maplibregl) return;
    const bounds = new maplibregl.LngLatBounds([here.lon, here.lat], [here.lon, here.lat]);
    needPlaces.slice(0, 3).forEach((item) => bounds.extend([item.lon, item.lat]));
    try {
      map.fitBounds(bounds, { padding: { top: 168, bottom: 196, left: 28, right: 28 }, maxZoom: 16, duration: 0 });
    } catch {
      map.jumpTo({ center: [here.lon, here.lat], zoom: 15 });
    }
  }, [needPlaces, here, tab, mapNeed]);

  const stale = manifest && daysSince(manifest.generatedAt) > (manifest.staleAfterDays || 180);
  const reminders = expiryReminders(kit);

  async function saveKit(next) {
    setKit(next);
    await idbSet("kit", next);
    if ((next || []).some((item) => item.checked || item.expiry)) askPersistAfterSave();
  }
  async function saveFamily(next) {
    const plan = normalizeFamily(next);
    setFamily(plan);
    await idbSet("family", plan);
    if (familyHasContent(plan)) askPersistAfterSave();
  }

  function openGuideLink(link) {
    if (link.action === "near") {
      if (link.layer) setNearType(link.layer);
      if (link.layer === "airraid" || link.layer === "shelters") setMapNeed("shelter");
      if (link.layer === "hospitals" || link.layer === "aed") setMapNeed("medical");
      if (link.layer === "water" || link.layer === "supply" || link.layer === "gas") setMapNeed("supply");
      setSheetOpen(true);
      location.hash = "#/map";
      return;
    }
    if (link.action === "map") {
      if (link.layer) setLayerOn((prev) => ({ ...prev, [link.layer]: true }));
      location.hash = "#/map";
      return;
    }
    if (link.action === "kit") {
      location.hash = "#/kit";
      return;
    }
    location.hash = "#/guide";
    const target = link.layer === "alerts" ? "alert-signals" : (link.layer || "");
    if (target) requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: "start" }));
  }

  async function exportFamilyPack() {
    const pack = await wrapPack("family", family);
    const result = await shareJson("family-emergency-card.json", pack);
    setShareStatus(result === "cancelled" ? "已取消分享。" : "家庭緊急卡已匯出，檔內含 SHA-256，匯入時會再核對。");
  }

  async function exportCountyPack(county) {
    if (!data || !county) {
      setShareStatus("請先下載資料，並選擇縣市。");
      return;
    }
    const packInfo = manifest?.basemap?.counties?.find?.((item) => item.county === county)
      || (manifest?.basemap?.packs || []).find((item) => item.county === county || item.name === county);
    let basemap = null;
    if (packInfo?.path && packInfo?.sha256) {
      const cache = await caches.open("offline-prep-data");
      const root = dataRootRef.current || await detectDataRoot();
      const hit = await cache.match(root + packInfo.path);
      if (hit) basemap = { path: packInfo.path, sha256: packInfo.sha256, bytes: packInfo.bytes || 0, county };
    }
    const payload = buildCountyPayload(data, county, {
      guideCards: QUICK_CARDS.map((card) => ({ id: card.id, title: card.title, note: card.note || "", steps: card.steps })),
      alertCards: ALERT_CARDS.map((card) => ({ id: card.id, title: card.title, note: card.note || "", sections: card.sections })),
      basemap,
      family: family?.shareOptIn ? familySummary(family) : null,
    });
    const pack = await wrapPack("county", payload, { county });
    const result = await shareJson(`offline-prep-${county}.json`, pack);
    const count = Object.values(payload.layers).reduce((sum, rows) => sum + rows.length, 0);
    if (basemap && result !== "cancelled") {
      const cache = await caches.open("offline-prep-data");
      const root = dataRootRef.current || await detectDataRoot();
      const hit = await cache.match(root + basemap.path);
      if (hit) {
        const blob = await hit.blob();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${county}-basemap.pmtiles`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      }
    }
    const baseNote = basemap ? "已附上本縣市底圖雜湊，並另存底圖檔；另一支手機匯入時會核對雜湊。" : "這次沒有附底圖。若要側載底圖，請先在地圖下載該縣市底圖再匯出。";
    const familyNote = payload.family ? "已依你的選擇放入家庭應變計畫。" : "這次沒有放入家庭應變計畫。";
    setShareStatus(result === "cancelled" ? "已取消分享。" : `已匯出 ${county} 縣市包，共 ${count} 筆，含手冊摘錄、指引卡與 SHA-256。${baseNote}${familyNote}`);
  }

  async function importBasemapFile(file) {
    setShareStatus("");
    try {
      const pack = await idbGet("county-pack");
      const expected = pack?.payload?.basemap;
      if (!expected?.sha256) throw new Error("請先匯入含底圖雜湊的縣市包。");
      const buf = await file.arrayBuffer();
      const hex = await sha256Hex(buf);
      if (hex !== expected.sha256) throw new Error("底圖雜湊不符，未匯入。");
      const cache = await caches.open("offline-prep-data");
      const root = dataRootRef.current || await detectDataRoot();
      await cache.put(root + expected.path, new Response(buf, { headers: { "Content-Type": "application/octet-stream" } }));
      setShareStatus(`已核對並保存 ${expected.county || ""} 底圖。`);
    } catch (err) {
      setShareStatus(err.message || String(err));
    }
  }

  function printAreaSheet() {
    if (!here) {
      setShareStatus("請先定位或手動選擇位置，才能產生附近地點的一頁紙。");
      location.hash = "#/map";
      return;
    }
    const html = sheetHtml({
      here,
      groups: nearbyForSheet(data, here, 5),
      family,
      generatedAt: new Date().toLocaleString("zh-TW", { hour12: false }),
      version: manifest?.version || "",
    });
    openPrintSheet(html);
  }

  async function importShareFile(file) {
    setShareStatus("");
    setError("");
    try {
      const pack = await verifyPack(JSON.parse(await file.text()));
      if (pack.kind === "family") {
        await saveFamily({ ...family, ...pack.payload });
        setShareStatus("家庭緊急卡已匯入，雜湊相符。");
        return;
      }
      if (pack.kind !== "county" || !pack.payload?.county) throw new Error("無法辨識的分享檔種類。未匯入。");
      const bundle = packToBundle(pack.payload);
      let familyNote = "";
      if (pack.payload.family && !familyHasContent(family)) {
        await saveFamily({ ...emptyFamily(), ...pack.payload.family, shareOptIn: false });
        familyNote = "縣市包裡的家庭應變計畫已寫入這支手機。";
      } else if (pack.payload.family) {
        familyNote = "這支手機已有家庭應變計畫，沒有覆蓋。";
      }
      if (!ready) {
        const savedImport = await saveSplitBundle(bundle);
        await hydrateBundle(savedImport.map, savedImport.rest);
        localStorage.setItem("offline-prep-has-data", "1");
        setShareStatus(`已匯入 ${pack.payload.county} 縣市包，雜湊相符。這是側載資料，範圍限於該縣市。${familyNote}`);
        return;
      }
      await idbSet("county-pack", pack);
      setShareStatus(`已核對 ${pack.payload.county} 縣市包雜湊。本機已有資料，未覆蓋現有資料包。${familyNote}`);
    } catch (err) {
      setShareStatus(err.message || String(err));
    }
  }

  async function downloadAlertAudio() {
    setShareStatus("");
    try {
      const cache = await caches.open("offline-prep-data");
      const next = { ...alertAudio };
      for (const clip of ALERT_CARDS.flatMap((card) => card.audio || [])) {
        const res = await fetch("/" + clip.file);
        if (!res.ok) throw new Error("無法下載官方示範音：" + clip.label);
        const buf = await res.arrayBuffer();
        const hex = await sha256Hex(buf);
        if (hex !== clip.sha256) throw new Error("示範音雜湊不符：" + clip.label);
        await cache.put("/" + clip.file, new Response(buf, { headers: { "Content-Type": "audio/mpeg" } }));
        next[clip.id] = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
      }
      setAlertAudio(next);
      setShareStatus("官方警報示範音已保存，可離線播放。這不能取代警報器或國家級警報。");
    } catch (err) {
      setShareStatus(err.message || String(err));
    }
  }

  const bootMap = tab === "map";
  const packReady = tierState.first || ready;
  const statusText = offlineStatus({ online, packReady });
  const showOffer = shouldOfferCountyPack({ visits: visitCount, nearbyOk, packReady, dismissed: offerDismissed });
  const offerCounty = packCounty || manualCounty || hereCounty || "";
  const offerBytes = manifest && offerCounty ? firstPackBytes(manifest, offerCounty, false) : 0;
  const mapMode = bootMap;

  return (
    <>
      <header class="appbar">
        <div class="row" style="justify-content:space-between">
          <button class="brand" onClick={() => { location.hash = "#/home"; }} aria-label="回到 DaiOne 首頁">
            <h1 class="sr-only">DaiOne</h1>
            <Wordmark />
          </button>
          <span class="status-chip" role="status">{statusLabel(statusText, uiLocale(locale))}</span>
        </div>
      </header>
      {mapMode ? null : (
        <p class="quiet-note">{t("quiet.note", uiLocale(locale))}{stale ? t("stale.note", uiLocale(locale)) : ""}</p>
      )}
      <main id="main" class={mapMode ? "map-main" : ""}>
        {error ? <p class="card" role="alert">{error}</p> : null}
        {mapError && tab === "map" ? <p class="card" role="alert">{mapError}</p> : null}
        {mapBooting && tab === "map" ? <p class="card" role="status">正在打開地圖。</p> : null}
        {progress ? (
          <p class="card" role="status">正在下載{progress.tier === "core" ? t("download.core") : t("download.first")}：{progress.label}（{progress.done}/{progress.total}）</p>
        ) : null}
        {placeBusy && !["go", "checkin", "guide", "kit", "family", "poster", "walk", "place"].includes(tab) ? <p class="card" role="status">{t("place.loading", uiLocale(locale))}</p> : null}
        {!online && !packReady && tab !== "guide" && tab !== "kit" ? (
          <p class="card" role="status">{OFFLINE_BASELINE}</p>
        ) : null}
        {needCounty && (tab === "map" || tab === "near" || tab === "search" || tab === "go" || tab === "more" || tab === "home") ? (
          <section class="card stack">
            <p>{t("place.needCounty", uiLocale(locale))}</p>
            <div class="county-grid">
              {COUNTY_CHOICES.map((county) => (
                <button key={county} onClick={() => { setNeedCounty(false); setPackCounty(county); setManualCounty(county); localStorage.setItem("offline-prep-county", county); ensurePlaceData({ county }); }}>{county}</button>
              ))}
            </div>
          </section>
        ) : null}

        {bootMap ? (
          <section class={"map-shell" + ((nearSheet || selected) ? " sheet-" + sheetSnap : "")}>
            <div class="map-chrome no-print">
            <div class="map-toolbar">
              <button class="primary locate-main" onClick={locate} disabled={locateBusy}>
                <Icon name="locate" size={18} />
                {locateBusy ? "定位中…" : "定位找附近"}
              </button>
              <button onClick={() => { setLayerPanel((v) => !v); }} aria-expanded={layerPanel}>
                <Icon name="layers" size={18} />
                進階圖層
              </button>
              <button onClick={() => {
                setPickMode((v) => {
                  const next = !v;
                  setShowFallback(next);
                  return next;
                });
              }}>
                <Icon name="pin" size={18} />
                {pickMode ? "取消選點" : "地圖選點"}
              </button>
              <button onClick={downloadBasemap}>
                <Icon name="map" size={18} />
                下載底圖
              </button>
              <button onClick={downloadLightBasemap}>
                <Icon name="map" size={18} />
                下載全國輕量底圖
              </button>
            </div>
            {basemapNote ? <p class="card" role="status">{basemapNote}</p> : null}
            <div class="need-chips" role="group" aria-label="地圖上要看什麼">
              {Object.entries(NEED_GROUPS).map(([key, group]) => (
                <button key={key} type="button" aria-pressed={mapNeed === key} onClick={() => { setMapNeed(key); setSheetOpen(true); setShowFallback(false); setPickMode(false); }}>
                  <Icon name={key === "medical" ? "hospital" : key === "supply" ? "supply" : "shelter"} size={18} />
                  {key === "medical" ? "醫療與 AED" : group.label}
                </button>
              ))}
              <button type="button" aria-pressed={mapNeed === "aed"} onClick={() => { setMapNeed("aed"); setSheetOpen(true); setShowFallback(false); setPickMode(false); }}>
                <Icon name="hospital" size={18} />
                AED
              </button>
            </div>
            {(hereCounty === "雲林縣" || hereCounty === "嘉義縣" || hereCounty === "金門縣") ? (
              <p class="card map-gap" role="status">這個縣市的官方防空清冊這次沒有可用的本縣點位。地圖上的防空點可能在鄰近縣市，不代表附近沒有避難處。請看現場「防空避難」標示，並聽警方與村里通知。</p>
            ) : null}
            {layerPanel ? (
              <div class="layer-sheet" role="group" aria-label="進階圖層">
                <p>平常先看最近的躲避、醫療、補給。這些圖層需要時再打開。</p>
                <details class="layer-note">
                  <summary>這些圖層是什麼</summary>
                  <p class="muted">核安計畫區由公告村里名單套疊村里界產生。公告 111-02-10，114-07-16 檢討後範圍不變。</p>
                  <p class="muted">斷層敏感區是公告範圍，不是斷層線。未下載時請到「更多」下載。</p>
                  <p class="muted">配售站與供水站只含本次取得的官方清冊。沒有座標的站點不會出現在地圖上。供水站狀態以官方公告為準。</p>
                </details>
                {layerOn.fault && !data?.["fault-zones.geojson"] ? <button onClick={downloadFaults}>下載選用的斷層敏感區圖層</button> : null}
                {layerOn.gas && !data?.["gas.json"] ? <button onClick={downloadGas}>下載選用的中油加油站</button> : null}
                {layerOn["tsunami-shelters"] && !data?.["tsunami-shelters.json"] ? <button onClick={downloadTsunamiShelters}>下載選用的適用海嘯收容處所</button> : null}
                <p class="muted">適用海嘯的收容處所來自官方避難收容清冊。這不是海嘯潛勢區，也不是避難路線。</p>
                {LAYERS.map(([key, label, color]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={!!layerOn[key]}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setLayerOn({ ...layerOn, [key]: on });
                        if (on && key === "tsunami-shelters" && !dataRef.current?.["tsunami-shelters.json"]) downloadTsunamiShelters();
                        else if (on && !dataRef.current?.[key + ".json"]) ensureLogical(key + ".json").catch((err) => setError(err.message || String(err)));
                      }}
                    />
                    <span class="layer-dot" style={{ background: color }} aria-hidden="true"></span>
                    <Icon name={layerIcon(key)} size={18} />
                    {label}
                  </label>
                ))}
                {[
                  ["debris", "土石流"],
                  ["landslide", "大規模崩塌"],
                  ["flood350", "淹水 350mm"],
                  ["flood650", "淹水 650mm"],
                  ["village", "村里界"],
                ].map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={!!layerOn[key]}
                      onChange={(e) => {
                        if (key === "flood650" && e.target.checked && !data?.["flood-24h650.geojson"]) downloadFlood650();
                        const file = { debris: "debris.geojson", landslide: "landslide.geojson", flood350: "flood-24h350.geojson", village: "boundary-village.geojson" }[key];
                        if (e.target.checked && file && !dataRef.current?.[file]) ensureLogical(file).catch((err) => setError(err.message || String(err)));
                        setLayerOn({ ...layerOn, [key]: e.target.checked });
                      }}
                    />
                    {label}
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={!!layerOn.epz}
                    onChange={(e) => setLayerOn({ ...layerOn, epz: e.target.checked })}
                  />
                  核安計畫區村里
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!layerOn.fault}
                    onChange={(e) => setLayerOn({ ...layerOn, fault: e.target.checked })}
                  />
                  活動斷層地質敏感區
                </label>
              </div>
            ) : null}
            </div>
            <div id="map" ref={mapNode} role="application" aria-label="離線地圖"></div>
            {locateError || showFallback ? (
              <div class="fallback-sheet card">
                {locateError ? <p role="alert">{locateError}</p> : <p>也可以手動選擇位置。定位只留在這支手機。</p>}
                {pickMode ? <p class="muted">請點地圖設定位置。</p> : null}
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
                <div class="row">
                  <button class="primary" onClick={useManualCenter} disabled={!manualCounty}>用這個位置</button>
                  <button onClick={() => { setShowFallback(false); setLocateError(""); }}>關閉</button>
                </div>
              </div>
            ) : null}
            {!layerPanel && !(locateError || showFallback) ? (
              <MapSheet snap={sheetOpen ? "full" : "peek"} onSnap={() => setSheetOpen((v) => !v)}>
                <div class="sheet-actions">
                  <button type="button" onClick={() => setSheetOpen((v) => !v)}>
                    <Icon name={sheetOpen ? "close" : "guide"} size={18} />
                    {sheetOpen ? "收起附近清單" : "打開附近清單"}
                  </button>
                </div>
                {sheetOpen ? (
                  here ? (
                    <>
                      <h3>{mapNeed === "aed" ? "最近的 AED" : mapNeed === "medical" ? "最近的醫院與 AED" : `最近的${(NEED_GROUPS[mapNeed] || NEED_GROUPS.shelter).label}`}</h3>
                      <p class="muted">{here.label}</p>
                      {needPlaces[0] ? (
                        <button class="primary" type="button" onClick={() => { setSelected(needPlaces[0]); location.hash = "#/walk/" + needPlaces[0].id; }}>帶我去最近的地點</button>
                      ) : null}
                      {needPlaces.length ? needPlaces.map((item, index) => (
                        <button
                          class="near-item"
                          key={item.id}
                          onClick={() => {
                            setSelected(item);
                            location.hash = "#/place/" + item.id;
                          }}
                        >
                          <span class="muted">{index + 1} · {layerLabel(item.type)}</span>
                          <strong>{item.name}</strong>
                          <span class="place-walk">{travelLine(item)}</span>
                          <span class="muted">{item.address}</span>
                        </button>
                      )) : <p class="muted">這附近還沒有可用的地點資料。</p>}
                      <details>
                        <summary>消防、警察、應變中心</summary>
                        {SECONDARY_PLACES.map(([key, label]) => {
                          const item = nearest(data?.[key + ".json"]?.records || [], here.lat, here.lon, 1)[0];
                          if (!item) return <p class="muted" key={key}>還沒有{label}資料。</p>;
                          return (
                            <button class="near-item" key={key} onClick={() => { setSelected({ ...item, type: key }); location.hash = "#/place/" + item.id; }}>
                              <span class="muted">{label}</span>
                              <strong>{item.name}</strong>
                              <span class="place-walk">{travelLine(item)}</span>
                            </button>
                          );
                        })}
                      </details>
                    </>
                  ) : (
                    <p class="muted">先按「定位找附近」，或用地圖選點。附近清單會列在這裡。</p>
                  )
                ) : null}
              </MapSheet>
            ) : null}
            <p class="map-attr muted">
              {basemapNote || "未下載縣市底圖時，顯示官方行政區界。"}
              {" "}定位只留在這支手機。
              {here ? ` 目前位置：${here.label}。` : ""}
            </p>
          </section>
        ) : null}

        {tab === "home" ? (
          <>
            <HomeScreen
              locale={locale}
              here={here}
              kit={kit}
              easyMode={easyMode}
              onNear={() => {
                location.hash = "#/map";
                setSheetOpen(true);
                setNearSheet(true);
                if (!here) locate();
              }}
              onAed={() => {
                setMapNeed("aed");
                setSheetOpen(true);
                location.hash = "#/map";
                if (!here) locate();
              }}
              onCheckin={() => { location.hash = "#/checkin"; }}
              onPoster={() => { location.hash = "#/poster"; }}
              onFamily={() => { location.hash = "#/family"; }}
              onSearch={() => { location.hash = "#/search"; }}
              onKit={() => { location.hash = "#/kit"; }}
              onGuide={() => { location.hash = "#/guide"; }}
              onDownloadPack={() => {
                location.hash = "#/more";
                setTimeout(() => document.getElementById("offline-download")?.scrollIntoView({ block: "start" }), 250);
              }}
              onLocale={saveLocale}
            />
            {showOffer ? (
              <article class="card stack offer-card">
                <p>{packReady && offerCounty && offerBytes ? `${offerCounty}離線包已留在這支手機（約 ${Math.round(offerBytes / 1024)} KB）。沒網路時也能查附近。` : offerCounty && offerBytes ? `想在沒網路時也能用？下載${offerCounty}離線包（約 ${Math.round(offerBytes / 1024)} KB）` : "想在沒網路時也能用？先選縣市，再下載該縣市離線包。"}</p>
                {offerCounty && offerBytes ? <p class="muted">實際大小 {formatPackSize(offerBytes)}。</p> : null}
                {packReady ? null : !offerCounty ? (
                  <div class="county-grid">
                    {COUNTY_CHOICES.map((county) => (
                      <button key={county} onClick={() => { setPackCounty(county); setManualCounty(county); localStorage.setItem("offline-prep-county", county); }}>{county}</button>
                    ))}
                  </div>
                ) : (
                  <button class="primary" onClick={() => downloadAll({ county: offerCounty, firstOnly: true })}>下載{offerCounty}離線包</button>
                )}
                <button onClick={() => { setOfferDismissed(true); localStorage.setItem("daione-offline-offer", "1"); }}>先不用</button>
              </article>
            ) : null}
            {!online && !packReady ? <p class="card" role="status">{OFFLINE_BASELINE}</p> : null}
            <AlertsPanel locale={locale} county={hereCounty || manualCounty || packCounty} online={online} />
            <StoragePanel
              evicted={evicted}
              refreshDue={refreshDue}
              persistNote={persistNote}
              persistState={persistState}
              packDate={manifest?.generatedAt || ""}
              online={online}
              onRedownload={() => downloadAll({ county: packCounty || manualCounty || hereCounty, fallback: !(packCounty || manualCounty || hereCounty) })}
              onPersist={requestPersist}
              onDismissRefresh={() => setRefreshDue(false)}
            />
          </>
        ) : null}

        {tab === "go" ? (
          <ScenarioScreen
            locale={locale}
            plainDefault={elderMode || easyMode}
            id={pageId}
            ready={ready}
            online={online}
            here={here}
            county={hereCounty || manualCounty || packCounty}
            data={data}
            onLocate={locate}
            onNeed={(need) => { if (need) setMapNeed(need); }}
            onNeedData={(logical) => ensureLogical(logical).catch((err) => setError(err.message || String(err)))}
            onDownloadTsunami={downloadTsunamiShelters}
            onDownloadNuclear={downloadNuclearRoutes}
            tsunamiReady={!!data?.["tsunami-shelters.json"]}
            nuclearReady={!!data?.["nuclear-routes.json"]}
            onWalk={(place) => {
              setSelected(place);
              location.hash = "#/walk/" + place.id;
            }}
            onOpenPlace={(place) => {
              setSelected(place);
              location.hash = "#/place/" + place.id;
            }}
          />
        ) : null}

        {tab === "walk" ? (
          <WalkScreen
            place={selected?.id === pageId ? selected : findPlace(data, pageId)}
            here={here}
            onBack={() => { location.hash = "#/place/" + pageId; }}
          />
        ) : null}

        {tab === "checkin" ? (
          <CheckinScreen
            family={family}
            here={here}
            data={data}
            onBack={() => { location.hash = "#/more"; }}
          />
        ) : null}

        {tab === "poster" ? (
          <PosterScreen
            data={data}
            here={here}
            manifest={manifest}
            onNeedData={(county) => ensurePlaceData({ county })}
            onBack={() => { location.hash = "#/more"; }}
          />
        ) : null}

        {tab === "place" ? (
          <PlaceScreen
            place={selected?.id === pageId ? selected : findPlace(data, pageId)}
            here={here}
            onBack={() => { location.hash = "#/map"; }}
            onCopy={async (place) => {
              const ok = await copyText(place.address || place.name);
              setToast(ok ? "地址已複製，可以貼給家人" : "這支手機無法自動複製，請長按地址");
            }}
            onOpen={(place) => {
              if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return;
              window.open(`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`, "_blank", "noopener");
            }}
          />
        ) : null}

        {tab === "ready" ? (
          <ReadyPanel
            ready={ready}
            manifest={manifest}
            family={family}
            persistState={persistState}
            estimate={estimate}
            county={hereCounty || manualCounty}
            updateDiff={updateDiff}
            onUpdate={() => downloadAll({ county: packCounty || manualCounty, fallback: !(packCounty || manualCounty) })}
            tierState={tierState}
            optionalReady={!!(data?.["fault-zones.geojson"] || data?.["gas.json"] || data?.["flood-24h650.geojson"])}
            onPrint={printAreaSheet}
            onPersist={requestPersist}
            progress={progress}
          />
        ) : null}

        {tab === "search" ? (
          <section>
            <label class="field">
              搜尋地點或指引
              <input
                value={query}
                onInput={(e) => { setQuery(e.target.value); setResultLimit(12); }}
                placeholder="例如：台大醫院、防空洞、附近避難所、臺北"
                enterkeyhint="search"
              />
            </label>
            <div class="chips" role="group" aria-label="設施類型">
              {TYPE_FILTERS.map(([key, label]) => (
                <button
                  key={key || "all"}
                  type="button"
                  aria-pressed={typeFilter === key}
                  onClick={() => setTypeFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p class="muted" role="status">{indexReady || prefixMap?.entries ? "可搜尋名稱、地址、縣市，以及官方手冊逐字內容。臺與台視為相同。" : "正在準備搜尋索引，地圖可以先使用。"}</p>
            {queryNote ? <p class="card" role="note">{queryNote}</p> : null}
            {query.includes("附近") ? (
              <p class="muted">{here ? "已依目前位置列出附近地點，也可繼續用關鍵字搜尋。" : "要查附近地點，請先到地圖按一鍵定位，或在附近頁手動選位置。"}</p>
            ) : null}
            {query.includes("附近") && here ? nearGroups.flatMap((group) => group.items.slice(0, 3).map((item) => (
              <button class="result card" key={"near-" + item.id} onClick={() => { setSelected(item); location.hash = "#/place/" + item.id; }}>
                <strong>{item.name}</strong>
                <span class="muted">{group.label} · {travelLine(item)}</span>
              </button>
            ))) : null}
            <div class="stack">
              {query.trim() && results.length === 0 && indexReady && !(query.includes("附近") && here) ? (
                <div class="card empty-state">
                  <EmptyArt kind="search" />
                  <p>巷子裡沒找到「{query}」。可改搜縣市、設施名稱，或臺／台其中一種寫法。</p>
                </div>
              ) : null}
              {!query.trim() ? (
                <div class="empty-state">
                  <EmptyArt />
                  <p>輸入地名、超商附近的設施，或巷弄裡的避難處。</p>
                </div>
              ) : null}
              {results.slice(0, resultLimit).map((hit) => (
                <button
                  class="result card"
                  key={hit.id}
                  onClick={() => {
                    if (hit.kind === "place") {
                      const rec = findPlace(data, hit.id);
                      setSelected(rec);
                      setHandbookHit(null);
                      location.hash = "#/place/" + hit.id;
                    } else if (hit.kind === "guide") {
                      setHandbookHit(null);
                      location.hash = "#/guide";
                      const id = String(hit.id || "").replace(/^guide-/, "");
                      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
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
              {results.length > resultLimit ? (
                <button type="button" onClick={() => setResultLimit((n) => n + 12)}>再顯示一些結果</button>
              ) : null}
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

        {tab === "near" ? (
          <section class="stack">
            <div class="row">
              <button class="primary" onClick={locate} disabled={locateBusy}>{locateBusy ? "定位中…" : "一鍵定位"}</button>
            </div>
            {!here ? (
              <div class="card empty-state">
                <EmptyArt />
                <p>還沒有位置，所以沒有附近清單。請按一鍵定位，或手動選擇縣市。</p>
              </div>
            ) : null}
            {locateError ? <p class="card" role="alert">{locateError}</p> : null}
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
            {here && nearList.length === 0 ? <p class="card">這個位置附近沒有已定位的{layerLabel(nearType)}。沒有官方座標的資料仍可在搜尋頁找到。</p> : null}
            {nearList.map((item) => (
              <article class="card" key={item.id}>
                <strong>{item.name}</strong>
                <div>{formatDistance(item.meters)} · 向{item.dirLabel}</div>
                <div class="muted">{item.address}</div>
                <PlaceMeta place={{ ...item, type: item.type || nearType }} />
                {Number.isFinite(item.lat) && Number.isFinite(item.lon) ? (
                  <button class="primary" type="button" onClick={() => { setSelected({ ...item, type: item.type || nearType }); location.hash = "#/walk/" + item.id; }}>帶我去</button>
                ) : null}
              </article>
            ))}
          </section>
        ) : null}

        {tab === "guide" ? (
          <Guides
            locale={locale}
            manifest={manifest}
            handbookRoot={handbookRoot}
            onLink={openGuideLink}
            alertAudio={alertAudio}
            onDownloadAudio={downloadAlertAudio}
            shareStatus={shareStatus}
            plainDefault={elderMode || easyMode}
          />
        ) : null}

        {tab === "privacy" ? <PrivacyScreen locale={locale} /> : null}

        {tab === "kit" ? (
          <KitChecklist items={kit} onChange={saveKit} reminders={reminders} />
        ) : null}

        {tab === "share" ? (
          <ShareScreen
            ready={ready}
            county={packCounty || hereCounty || manualCounty}
            shareStatus={shareStatus}
            onSharePack={() => exportCountyPack(packCounty || hereCounty || manualCounty)}
            onShareFamily={exportFamilyPack}
            onImport={importShareFile}
            onBack={() => { location.hash = "#/more"; }}
          />
        ) : null}

        {tab === "mesh" ? (
          MeshScreen ? <MeshScreen onBack={() => { location.hash = "#/more"; }} /> : <p class="card" role="status">正在打開實驗功能。</p>
        ) : null}

        {tab === "family" ? (
          <FamilyPlan
            family={family}
            onSave={saveFamily}
            here={here}
            data={data}
            onBack={() => { location.hash = "#/more"; }}
            onPickMap={() => { location.hash = "#/map"; }}
          />
        ) : null}

        {tab === "more" ? (
          <More
            manifest={manifest}
            family={family}
            onFamily={saveFamily}
            theme={theme}
            setTheme={setTheme}
            persistState={persistState}
            estimate={estimate}
            installEvent={installEvent}
            onDownloadCounty={() => downloadAll({ county: packCounty || manualCounty || hereCounty, firstOnly: true, fallback: !(packCounty || manualCounty || hereCounty) })}
            onDownload={() => downloadAll({ county: packCounty || manualCounty || hereCounty, fallback: !(packCounty || manualCounty || hereCounty) })}
            countyBytes={manifest && (packCounty || manualCounty || hereCounty) ? firstPackBytes(manifest, packCounty || manualCounty || hereCounty, false) : 0}
            coreBytes={manifest?.totalDataBytes || 0}
            packReady={tierState.first || ready}
            onDownloadFaults={downloadFaults}
            faultReady={!!data?.["fault-zones.geojson"]}
            onDownloadGas={downloadGas}
            gasReady={!!data?.["gas.json"]}
            onDownloadFlood650={downloadFlood650}
            flood650Ready={!!data?.["flood-24h650.geojson"]}
            onDownloadTsunami={downloadTsunamiShelters}
            tsunamiReady={!!data?.["tsunami-shelters.json"]}
            onDownloadNuclear={downloadNuclearRoutes}
            nuclearReady={!!data?.["nuclear-routes.json"]}
            largeText={largeText}
            setLargeText={setLargeText}
            highContrast={highContrast}
            setHighContrast={setHighContrast}
            easyMode={easyMode}
            setEasyMode={setEasyMode}
            elderMode={elderMode}
            setElderMode={setElderMode}
            onPrint={printAreaSheet}
            onImportBasemap={importBasemapFile}
            updateDiff={updateDiff}
            ready={ready}
            counties={counties}
            defaultCounty={hereCounty || manualCounty}
            onExportFamily={exportFamilyPack}
            onExportCounty={exportCountyPack}
            onImport={importShareFile}
            shareStatus={shareStatus}
            locale={locale}
            onLocale={saveLocale}
          />
        ) : null}
      </main>
      <nav class="tabs" aria-label="主要功能">
        {TABS.map(([id, label, icon]) => (
          <button key={id} aria-current={tab === id || (id === "home" && (tab === "go" || tab === "guide")) || (id === "map" && (tab === "place" || tab === "walk" || tab === "near" || tab === "search")) || (id === "more" && (tab === "share" || tab === "mesh" || tab === "ready" || tab === "family" || tab === "privacy" || tab === "checkin" || tab === "poster")) ? "page" : undefined} onClick={() => { location.hash = "#/" + id; }}>
            <Icon name={icon} size={20} />
            {t(label, uiLocale(locale))}
          </button>
        ))}
      </nav>
      {toast ? <div class="toast" role="status">{toast}</div> : null}
    </>
  );
}

const COUNTY_CHOICES = ["臺北市", "新北市", "桃園市", "臺中市", "臺南市", "高雄市", "基隆市", "新竹市", "嘉義市", "新竹縣", "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣"];

function DownloadPanel({ progress, onDownload, onImport, persistState, installEvent, estimate, shareStatus, easyMode, onEasy, onGuide, onKit, awaitDownload, needCounty, onCounty, onFallback }) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <section class="card stack">
      <h2>{t("download.title")}</h2>
      <p>{t("download.notice")}</p>
      {awaitDownload ? <p>{t("download.ask")}</p> : null}
      {needCounty ? (
        <div class="stack">
          <p>{t("download.county")}</p>
          <div class="county-grid">
            {COUNTY_CHOICES.map((county) => (
              <button key={county} onClick={() => onCounty(county)}>{county}</button>
            ))}
          </div>
          <button onClick={onFallback}>{t("download.fallback")}</button>
        </div>
      ) : null}
      <div class="row">
        <button onClick={onGuide}>{t("download.guide")}</button>
        <button onClick={onKit}>{t("download.kit")}</button>
        {!easyMode ? <button onClick={onEasy}>{t("download.easy")}</button> : null}
      </div>
      <p class="muted">儲存狀態：{persistState}</p>
      <p class="muted">{persistExplanation(ios)}</p>
      {estimate ? <p class="muted">{estimate}</p> : null}
      {awaitDownload || needCounty ? null : <button class="primary" onClick={onDownload} disabled={!!progress}>{progress ? "下載中" : t("download.start")}</button>}
      {awaitDownload ? <button class="primary" onClick={onDownload}>{t("download.start")}</button> : null}
      <label class="btn">
        匯入縣市包或家庭緊急卡
        <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
      </label>
      <p class="muted">側載檔必須含 SHA-256。雜湊不符就不會匯入。</p>
      {shareStatus ? <p class="share-status" role="status">{shareStatus}</p> : null}
      {progress ? (
        <div>
          <div class="progress" aria-hidden="true"><span style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <p>正在下載{progress.tier === "core" ? t("download.core") : t("download.first")}：{progress.label}（{progress.done}/{progress.total}）</p>
        </div>
      ) : null}
      {installEvent ? <button onClick={() => installEvent.prompt()}>安裝到手機</button> : null}
      {ios ? <p>iPhone：用 Safari 開啟本頁，點分享，再選「加入主畫面」。加入後再開一次，資料比較不容易被系統清除。</p> : <p>Android Chrome：可用瀏覽器選單的「安裝應用程式」或「加到主畫面」。</p>}
    </section>
  );
}

function PlaceCard({ place, onCopy, onOpen }) {
  const kind = place.type || "";
  return (
    <article class="card">
      <span class={"place-badge " + kind}>{layerLabel(kind) || "地點"}</span>
      <h2>{place.name}</h2>
      <p>{place.address || "官方清單未列地址"}</p>
      {place.type === "hospitals" && (place.hazards || place.grade) ? <p>緊急醫療能力：{place.hazards || place.grade}</p> : null}
      {place.type === "water" && place.grade ? <p>{place.grade}</p> : null}
      {place.meters != null ? <p>{formatDistance(place.meters)} · 向{place.dirLabel}</p> : null}
      {!Number.isFinite(place.lat) || !Number.isFinite(place.lon) ? <p>沒有可標示的官方座標，只供搜尋。</p> : null}
      <div class="place-actions">
        {onCopy ? <button onClick={onCopy}><Icon name="copy" size={18} /> 複製地址</button> : null}
        {onOpen && Number.isFinite(place.lat) && Number.isFinite(place.lon) ? <button onClick={onOpen}><Icon name="external" size={18} /> 用其他地圖開啟</button> : null}
      </div>
      <PlaceMeta place={place} />
    </article>
  );
}

function coordNote(place) {
  const quality = place?.coordQuality || "";
  if (quality === "fixed_swapped") return "座標已依臺灣範圍改正。";
  if (quality === "doorplate_exact") return "座標來自官方門牌位置資料的精確比對。";
  if (quality === "doorplate_primary") return "座標比對到官方地址所列的第一個門牌。其他門牌沒有另標一點。";
  if (quality === "approximate_osm") return "這是約略位置，不是官方門牌座標。";
  if (quality === "official_cdc_coordinate") return "座標來自疾病管制署官方醫療院所清單。";
  if (quality === "official_county_coordinate") return "座標來自縣市政府官方醫療院所清單。";
  return "";
}

function PlaceMeta({ place }) {
  const src = place.source || {};
  return (
    <p class="muted">
      {place.capacity ? `容量 ${place.capacity}。` : ""}
      {place.floor ? `樓層 ${place.floor}。` : ""}
      {place.type !== "hospitals" && place.hazards ? `適用：${place.hazards}。` : ""}
      {place.phone ? `電話 ${place.phone}。` : ""}
      {coordNote(place)}
      來源：{src.agency || "資料清單"}
    </p>
  );
}

function ReadAloud({ text, ui }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(speechAvailable()); }, []);
  if (!ready) return null;
  return <button type="button" onClick={() => speakZhTw(text)}>{t("plain.read", ui)}</button>;
}

function CardPlain({ id, lines, sourceText, plainDefault, locale }) {
  const ui = uiLocale(locale || "zh-TW");
  const [plain, setPlain] = useState(!!plainDefault);
  useEffect(() => { setPlain(!!plainDefault); }, [plainDefault, id]);
  if (contentLocale(locale || "zh-TW") !== "zh-TW") return null;
  const shown = plain ? lines : null;
  return (
    <div class="plain-block">
      <div class="row">
        <button type="button" aria-pressed={plain} onClick={() => setPlain((value) => !value)}>{plain ? t("plain.official", ui) : t("plain.show", ui)}</button>
        <ReadAloud text={plain ? lines.join("") : sourceText} ui={ui} />
      </div>
      {plain ? (
        <div class="plain-lines">
          <p class="review-status">{t("plain.note", ui)}</p>
          {shown.map((line) => <p key={line}>{line}</p>)}
        </div>
      ) : null}
    </div>
  );
}

function AlertsPanel({ locale, county, online }) {
  const ui = uiLocale(locale || "zh-TW");
  const [cache, setCache] = useState(() => readAlertCache());
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!online) {
      setStatus(cache ? "offline" : "offline-empty");
      return undefined;
    }
    let stop = false;
    setStatus("loading");
    fetch("/api/alerts").then((res) => {
      if (!res.ok) throw new Error("alerts");
      return res.json();
    }).then((body) => {
      if (stop) return;
      writeAlertCache(body);
      setCache(body);
      setStatus("live");
    }).catch(() => {
      if (!stop) setStatus(cache ? "cached" : "failed");
    });
    return () => { stop = true; };
  }, [online]);
  if (!county) return null;
  const rows = countyAlerts(cache?.alerts || [], county);
  const when = cache?.fetchedAt ? new Date(cache.fetchedAt).toLocaleString("zh-TW", { hour12: false, timeZone: "Asia/Taipei" }) : "";
  return (
    <article class="card stack" id="live-alerts">
      <h2>{t("alerts.title", ui)}</h2>
      <p class="muted">{t("alerts.source", ui)}</p>
      {!online && cache ? <p role="status">{t("alerts.offline", ui)} {when}。{t("alerts.notLive", ui)}</p> : null}
      {online && status === "loading" && !cache ? <p role="status">{t("alerts.loading", ui)}</p> : null}
      {status === "failed" || status === "offline-empty" ? <p role="status">{t("alerts.failed", ui)}<a href="https://alerts.ncdr.nat.gov.tw/web">{t("alerts.platform", ui)}</a></p> : null}
      {online && cache && status !== "live" ? <p class="muted">{t("alerts.fetched", ui)} {when}。</p> : null}
      {online && status === "live" ? <p class="muted">{t("alerts.fetched", ui)} {when}。{t("alerts.publicDomain", ui)}</p> : null}
      {cache && rows.length === 0 ? <p>{t("alerts.none", ui)}</p> : null}
      {rows.slice(0, 8).map((alert) => (
        <div class="quote" key={alert.id}>
          <strong>{alert.title}</strong>
          <p>{alert.description}</p>
          <p class="muted">來源：{alert.sender || "民生示警公開資料平台"}。發布時間：{alert.sent}。</p>
          <p class="muted">
            {alert.web ? <a href={alert.web}>{t("alerts.page", ui)}</a> : null}
            {alert.web ? " " : ""}
            <a href={alert.capUrl}>{t("alerts.cap", ui)}</a>
            {" "}
            <a href="https://alerts.ncdr.nat.gov.tw/web">{t("alerts.board", ui)}</a>
          </p>
        </div>
      ))}
    </article>
  );
}

function Guides({ locale, manifest, handbookRoot, onLink, alertAudio, onDownloadAudio, shareStatus, plainDefault }) {
  const ui = uiLocale(locale);
  return (
    <section>
      <p class="muted">{t("guide.intro", ui)}{contentLocale(locale) === "zh-TW" ? t("guide.plainNote", ui) : ""}</p>
      <button onClick={() => { location.hash = "#/kit"; }}>{t("guide.openKit", ui)}</button>
      <h2>{t("guide.quick", ui)}</h2>
      {QUICK_CARDS.map((card) => (
        <article class="card quick-card" key={card.id} id={card.id}>
          <h3>{cardTitle(card.id, card.title, ui)}</h3>
          <p class="review-status">{reviewText(card.id, ui)}</p>
          <CardPlain
            id={card.id}
            locale={locale}
            plainDefault={plainDefault}
            sourceText={card.steps.map((step) => step.text).join("")}
            lines={card.steps.flatMap((step) => plainLines(step.text))}
          />
          {card.steps.map((step, index) => (
            <CitedPassage
              key={card.id + index}
              locale={locale}
              quoteKey={card.id + "#" + index}
              text={step.text}
              source={step.source}
              page={step.page}
              url={step.url}
            />
          ))}
          <CompanionQuotes locale={locale} cardId={card.id} />
          <p class="muted">{t("guide.source", ui)}{[...new Set(card.steps.map((step) => step.source))].join("、")}。<a href={card.steps[0].url}>{t("quote.sourceLink", ui)}</a></p>
          {card.note ? <p class="muted">{card.note}</p> : null}
          <div class="row">
            {card.links.map((link) => (
              <button key={link.label} onClick={() => onLink(link)}>{link.label}</button>
            ))}
          </div>
        </article>
      ))}
      <h2>{t("guide.alerts", ui)}</h2>
      {ALERT_CARDS.map((card) => (
        <article class="card quick-card" key={card.id} id={card.id}>
          <h3>{cardTitle(card.id, card.title, ui)}</h3>
          <p class="review-status">{reviewText(card.id, ui)}</p>
          <CardPlain
            id={card.id}
            locale={locale}
            plainDefault={plainDefault}
            sourceText={card.sections.map((sec) => sec.quote).join("")}
            lines={card.sections.flatMap((sec) => plainLines(sec.quote))}
          />
          {card.note ? <p class="muted">{card.note}</p> : null}
          {card.sections.map((sec, index) => (
            <div class="quote step" key={sec.heading}>
              <strong>{sec.heading}</strong>
              <CitedPassage
                locale={locale}
                quoteKey={card.id + "#" + index}
                text={sec.quote}
                source={sec.source}
                page={sec.page}
                url={sec.url}
              />
            </div>
          ))}
          <p class="muted">{t("guide.source", ui)}{[...new Set(card.sections.map((sec) => sec.source))].join("、")}。{[...new Set(card.sections.map((sec) => sec.url).filter(Boolean))].map((url, index) => <span key={url}>{index ? " " : ""}<a href={url}>{t("quote.sourceLink", ui)}</a></span>)}</p>
          {card.audio?.length ? (
            <div class="stack">
              <button onClick={onDownloadAudio}>下載官方警報示範音</button>
              <p class="muted">來源：臺灣全民安全指引。授權依該站政府資料開放宣告，政府資料開放授權條款第 1 版。示範音不能取代警報器。</p>
              {card.audio.map((clip) => (
                <label class="field" key={clip.id}>
                  {clip.label}
                  {alertAudio?.[clip.id] ? <audio controls src={alertAudio[clip.id]} preload="none" /> : <span class="muted">尚未下載，目前只能閱讀文字說明。</span>}
                </label>
              ))}
              {shareStatus ? <p class="share-status" role="status">{shareStatus}</p> : null}
            </div>
          ) : null}
          {card.id === "alert-signals" ? (
            <button onClick={() => onLink({ action: "near", layer: "airraid" })}>找最近的防空避難</button>
          ) : null}
        </article>
      ))}
      <h2>{t("guide.excerpts", ui)}</h2>
      <p class="muted">{t("guide.excerptsNote", ui)}</p>
      {GUIDES.map((guide) => (
        <article class="card" key={guide.id} id={guide.id}>
          <h3>{cardTitle(guide.id, guide.title, ui)}</h3>
          <p class="review-status">{reviewText(guide.id, ui)}</p>
          <CardPlain
            id={guide.id}
            locale={locale}
            plainDefault={plainDefault}
            sourceText={guide.sections.map((sec) => sec.quote).join("")}
            lines={guide.sections.flatMap((sec) => plainLines(sec.quote))}
          />
          {guide.sections.map((sec, index) => (
            <div class="quote" key={sec.heading}>
              <strong>{sec.heading}</strong>
              <CitedPassage
                locale={locale}
                quoteKey={guide.id + "#" + index}
                text={sec.quote}
                source={sec.source}
                page={sec.page}
                url={sec.url}
              />
              {sec.note ? <p class="muted">{sec.note}</p> : null}
            </div>
          ))}
          <p class="muted">{t("guide.source", ui)}{[...new Set(guide.sections.map((sec) => sec.source))].join("、")}。{[...new Set(guide.sections.map((sec) => sec.url).filter(Boolean))].map((url, index) => <span key={url}>{index ? " " : ""}<a href={url}>{t("quote.sourceLink", ui)}</a></span>)}</p>
        </article>
      ))}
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

function KitChecklist({ items, onChange, reminders }) {
  const progress = kitProgress(items);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState("");

  function update(id, patch) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function addCustom() {
    const label = draft.trim();
    if (!label) return;
    onChange([
      ...items,
      {
        id: "custom-" + Date.now(),
        label,
        group: "自訂",
        qty: "1",
        expiry: "",
        checked: false,
        custom: true,
        tracksExpiry: true,
        source: "",
        page: "",
      },
    ]);
    setDraft("");
  }

  function resetKit() {
    if (!confirm("要恢復官方預設清單嗎？自訂項目與勾選、數量、效期都會清除。")) return;
    onChange(defaultKit());
  }

  return (
    <article class="card kit" id="kit-checklist">
      <div class="kit-head">
        <div class="ready-ring" style={{ "--pct": progress.pct }} aria-hidden="true">{progress.pct}%</div>
        <div>
          <h2>避難包待辦清單</h2>
          <p class="muted">預設項目文字取自《全民國防應變手冊》第 8–9 頁。勾選、數量與效期只存在這支手機。</p>
          <p>已完成 {progress.done} / {progress.total}（{progress.pct}%）</p>
        </div>
      </div>
      {reminders.length ? (
        <div class="reminders" role="status">
          <strong>效期提醒</strong>
          <ul>
            {reminders.map((item) => (
              <li key={item.id}>{item.label}：{item.status}（{item.expiry}）</li>
            ))}
          </ul>
        </div>
      ) : null}
      {["必備", "其他", "家庭", "自訂"].map((group) => {
        const rows = items.filter((item) => item.group === group);
        if (!rows.length) return null;
        return (
          <section key={group}>
            <h3>{group}</h3>
            {rows.map((item) => (
              <div class={"kit-row" + (item.checked ? " done" : "")} key={item.id}>
                <label class="kit-check">
                  <input
                    type="checkbox"
                    checked={!!item.checked}
                    onChange={(e) => update(item.id, { checked: e.target.checked })}
                  />
                  <span>{item.label}</span>
                </label>
                <div class="kit-meta">
                  <label>
                    數量
                    <input
                      inputmode="decimal"
                      value={item.qty}
                      onInput={(e) => update(item.id, { qty: e.target.value })}
                    />
                  </label>
                  {item.tracksExpiry || item.custom ? (
                    <label>
                      效期
                      <input
                        type="date"
                        value={item.expiry || ""}
                        onInput={(e) => update(item.id, { expiry: e.target.value })}
                      />
                    </label>
                  ) : null}
                </div>
                {item.custom ? (
                  <div class="row">
                    {editing === item.id ? (
                      <input
                        value={item.label}
                        onInput={(e) => update(item.id, { label: e.target.value })}
                      />
                    ) : null}
                    <button onClick={() => setEditing(editing === item.id ? "" : item.id)}>
                      {editing === item.id ? "完成" : "修改"}
                    </button>
                    <button onClick={() => {
                      if (confirm("刪除這個自訂項目？")) onChange(items.filter((row) => row.id !== item.id));
                    }}>刪除</button>
                  </div>
                ) : (
                  <p class="muted">來源：{item.source}，頁 {item.page}</p>
                )}
              </div>
            ))}
          </section>
        );
      })}
      <label class="field">
        新增自訂項目
        <input value={draft} onInput={(e) => setDraft(e.target.value)} placeholder="例如：個人藥盒" />
      </label>
      <div class="row">
        <button class="primary" onClick={addCustom}>加入清單</button>
        <button onClick={resetKit}>重設清單</button>
      </div>
    </article>
  );
}

function StoragePanel({ evicted, refreshDue, persistNote, persistState, packDate, online, onRedownload, onPersist, onDismissRefresh }) {
  return (
    <article class="card stack" id="storage-panel">
      <h2>這支手機上的資料</h2>
      {evicted ? (
        <>
          <p role="status">先前下載的離線包已經不在這支手機上。瀏覽器可能清掉了資料。</p>
          {online ? <button class="primary" onClick={onRedownload}>重新下載離線包</button> : <p>連上網路後，可以再下載一次。</p>}
        </>
      ) : null}
      {refreshDue ? (
        <>
          <p>已經超過 30 天沒有打開。連線時請再打開一次，或更新離線包，資料才會保持在比較新的狀態。</p>
          <button onClick={onDismissRefresh}>知道了</button>
        </>
      ) : null}
      {persistNote ? <p>{persistExplanation(isIos(navigator.userAgent))}</p> : null}
      <p>儲存狀態：{persistState}</p>
      <p>資料日期：{packDate ? formatWhen(packDate) : "尚未下載"}</p>
      {persistState === "已持久保存" ? null : <button onClick={onPersist}>請求持久保存</button>}
    </article>
  );
}

function HomeScreen({ locale, here, kit, easyMode, onNear, onAed, onCheckin, onPoster, onFamily, onSearch, onKit, onGuide, onDownloadPack, onLocale }) {
  const ui = uiLocale(locale);
  const progress = kitProgress(kit);
  const left = Math.max(0, progress.total - progress.done);
  const scenarioTitle = (item) => (ui === "en" ? t("scenario." + item.id, ui) : item.title);
  const shortcuts = (
    <div class="home-tools">
      <button onClick={onAed}><Icon name="hospital" size={20} />{t("home.aed", ui)}</button>
      <button onClick={onCheckin}>{t("home.checkin", ui)}</button>
      <button onClick={onPoster}>{t("home.poster", ui)}</button>
      <button onClick={onFamily}>{t("home.family", ui)}</button>
      <button onClick={onKit}><Icon name="kit" size={20} />{ui === "en" ? `${t("home.kitLeft", ui)}: ${left}` : `避難包還有 ${left} 項沒準備`}</button>
      <button onClick={onSearch}><Icon name="search" size={20} />{t("home.search", ui)}</button>
      <button onClick={onGuide}><Icon name="guide" size={20} />{t("home.guide", ui)}</button>
      <button onClick={onDownloadPack}>{t("home.download", ui)}</button>
    </div>
  );
  const languageRow = (
    <label class="field">
      {t("lang.label", ui)}
      <select value={locale} onChange={(e) => onLocale(e.target.value)}>
        {CONTENT_LOCALES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
  );
  if (easyMode) {
    return (
      <section class="easy-home">
        {languageRow}
        <h2 class="ask">{t("home.ask", ui)}</h2>
        <button class="primary" onClick={onNear}><Icon name="pin" size={22} />{t("home.where", ui)}</button>
        <button class="primary" onClick={onAed}>{t("home.aed", ui)}</button>
        <button class="primary" onClick={onCheckin}>{t("home.checkin", ui)}</button>
        {SCENARIOS.map((item) => (
          <button class="primary" key={item.id} onClick={() => { location.hash = "#/go/" + item.id; }}>
            <Icon name={item.icon} size={22} />
            {scenarioTitle(item)}
          </button>
        ))}
        <button class="primary" onClick={onPoster}>{t("home.poster", ui)}</button>
        <button class="primary" onClick={onFamily}>{t("home.family", ui)}</button>
        <button class="primary" onClick={onKit}><Icon name="kit" size={22} />{t("tab.kit", ui)}</button>
        <button class="primary" onClick={onGuide}><Icon name="guide" size={22} />{t("home.guide", ui)}</button>
        <button class="primary" onClick={onDownloadPack}>{t("home.download", ui)}</button>
      </section>
    );
  }
  return (
    <section>
      {languageRow}
      {here ? <p class="muted">{here.label}</p> : <p class="muted">{t("home.locateHint", ui)}</p>}
      <h2 class="ask">{t("home.ask", ui)}</h2>
      <button class="primary" onClick={onNear}>
        <Icon name="pin" size={22} />
        {t("home.where", ui)}
      </button>
      {shortcuts}
      <div class="scenario-list">
        {SCENARIOS.map((item) => (
          <button class="scenario" key={item.id} onClick={() => { location.hash = "#/go/" + item.id; }}>
            <Icon name={item.icon} size={24} />
            <span class="scenario-text">
              <strong>{scenarioTitle(item)}</strong>
              {ui === "en" ? null : <small>{item.hint}</small>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ScenarioScreen({ locale, id, ready, online, here, county, data, onLocate, onNeed, onNeedData, onOpenPlace, onWalk, onDownloadTsunami, onDownloadNuclear, tsunamiReady, nuclearReady, plainDefault }) {
  const ui = uiLocale(locale);
  const scenario = scenarioById(id);
  const card = scenarioCard(id);
  const steps = scenarioSteps(id, 5);
  const places = useMemo(() => scenarioPlaces(scenario, data, here, 4), [here, data, scenario]);
  const flood = scenario.id === "typhoon" && here
    ? floodAt(data?.["flood-24h350.geojson"], here.lon, here.lat)
    : null;
  const tsunamiPlaces = useMemo(() => nearestTsunamiShelters(data, here, 3), [data, here]);
  const epzPlace = here ? villageAt(data?.["epz-villages.geojson"], here.lon, here.lat) : null;
  const nuclearRows = routesForVillage(data?.["nuclear-routes.json"], epzPlace);
  const [alertCache, setAlertCache] = useState(() => readAlertCache());
  useEffect(() => {
    if ((scenario.id === "nuclear" || scenario.id === "quake" || scenario.id === "tsunami") && !data?.["epz-villages.geojson"]) {
      onNeedData?.("epz-villages.geojson");
    }
  }, [scenario.id, data]);
  useEffect(() => {
    if (scenario.id !== "typhoon" || !online) return undefined;
    let stop = false;
    fetch("/api/alerts").then((res) => {
      if (!res.ok) throw new Error("alerts");
      return res.json();
    }).then((body) => {
      if (stop) return;
      writeAlertCache(body);
      setAlertCache(body);
    }).catch(() => {});
    return () => { stop = true; };
  }, [scenario.id, online]);
  const floodNotice = scenario.id === "typhoon" ? floodAlerts(alertCache?.alerts || [], county) : [];
  return (
    <section class="stack scenario-page">
      <button class="back-link" onClick={() => { location.hash = "#/home"; }}>
        <Icon name="home" size={18} />
        {t("home.back", ui)}
      </button>
      <h2>{ui === "en" ? t("scenario." + scenario.id, ui) : scenario.title}</h2>
      {scenario.id === "quake" || scenario.id === "tsunami" ? (
        <article class="card stack" id="tsunami-answer">
          <h3>這個位置是否在海嘯潛勢區</h3>
          <p>{tsunamiZoneSummary({ here, zoneLoaded: false })}</p>
          <p class="muted">這些是官方避難收容清冊裡，適用災害類別含海嘯的處所。這不是海嘯潛勢區，也不是避難路線。</p>
          {!tsunamiReady ? <button type="button" onClick={onDownloadTsunami}>下載選用的適用海嘯收容處所</button> : <p class="muted">已保存適用海嘯的收容處所清單。</p>}
          {tsunamiPlaces.map((item) => (
            <button class="near-item" key={item.id} onClick={() => onOpenPlace({ ...item, type: item.type || "shelters" })}>
              <strong>{item.name}</strong>
              <span class="place-walk">{travelLine(item)}</span>
              <span class="muted">{item.address}</span>
            </button>
          ))}
          {scenario.id === "quake" ? <button type="button" onClick={() => { location.hash = "#/go/tsunami"; }}>若在海邊或聽到海嘯警報</button> : null}
          <p class="muted">官方海嘯潛勢圖這次沒有可重製的下載檔。連線時可看 <a href="https://datahub.ncdr.nat.gov.tw/dataset/detail?pid=8a83d05a-27ac-42a7-ad17-ad0eca0e016a">國家災害防救科技中心海嘯潛勢資料說明</a>，並聽中央氣象署與村里通知。這裡只提供連結，不抓取那些網頁的內容。</p>
        </article>
      ) : null}
      {scenario.layers.length ? (
        <article class="card stack" id="where-to-go">
          <h3>{t("scenario.nearby", ui)}</h3>
          {scenario.id === "nuclear" ? <p class="muted">這裡列的是附近官方避難點，不是核安疏散路線。疏散文字在下面。</p> : null}
          {beyondWalking(places) ? <p class="muted">最近的官方點超過步行距離時，仍列在這裡。較近的點附腳踏車與開車估算；很遠的點只列直線距離。</p> : null}
          {!ready ? <p>{online ? t("scenario.placesLoading", ui) : t("scenario.placesOffline", ui)}</p> : null}
          {ready && !here ? (
            <button class="primary" onClick={onLocate}><Icon name="locate" size={20} />{t("scenario.locate", ui)}</button>
          ) : null}
          {places[0] ? (
            <button class="primary" type="button" onClick={() => onWalk(places[0])}>帶我去最近的地點</button>
          ) : null}
          {places.map((item, index) => (
            <button class="near-item" key={item.id} onClick={() => onOpenPlace(item)}>
              <span class="muted">{index + 1} · {layerLabel(item.type)}{item.hazards ? ` · ${item.hazards}` : ""}</span>
              <strong>{item.name}</strong>
              <span class="place-walk">{travelLine(item)}</span>
              <span class="muted">{[item.county, item.address].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
          {ready && here && !places.length ? <p class="muted">這份官方清冊目前沒有可標示的點。請看現場標示，並聽現場人員指示。</p> : null}
          <button onClick={() => { onNeed(scenario.need); location.hash = "#/map"; }}>
            <Icon name="map" size={20} />
            {t("scenario.openMap", ui)}
          </button>
        </article>
      ) : null}
      {scenario.id === "nuclear" ? (
        <article class="card stack" id="nuclear-route">
          <h3>這一里的核安疏散資料</h3>
          {!data?.["epz-villages.geojson"] ? <p>核安計畫區村里資料還沒載入。載入後才能對照這個位置落在哪一里。</p> : null}
          <p>{nuclearRouteSummary(epzPlace, nuclearRows, nuclearReady)}</p>
          {!nuclearReady ? <button type="button" onClick={onDownloadNuclear}>下載選用的核安疏散文字</button> : null}
          {nuclearRows.map((row) => (
            <div class="quote" key={row.county + row.village}>
              <strong>{row.county}{row.town}{row.village}</strong>
              <p>集結點：{row.assembly || "簡表未列"}</p>
              {row.registration ? <p>登記編管：{row.registration}</p> : null}
              {row.protection ? <p>防護站：{row.protection}</p> : null}
              {row.shelter ? <p>收容處所：{row.shelter}</p> : null}
              {row.routeAvailable ? <p>官方路線文字：{row.route}</p> : <p>{row.routeGap}</p>}
              <p class="muted">{row.source} · <a href={row.sourceUrl}>官方頁面</a></p>
            </div>
          ))}
          <p class="muted">地圖不畫疏散路線，因為這次沒有官方路線圖資。路線若有，只顯示計畫裡的文字。軍事處所不列出。</p>
          <p class="muted">新北市完整計畫：<a href="https://www.nusc.gov.tw/share/file/emergency/H~Q76vh8qScSmj7RLt~UsA__.pdf">115年5月修訂</a>。屏東縣計畫：<a href="https://www.nusc.gov.tw/share/file/emergency/gg-ijj6V~dLt4SflHs7rDw__.pdf">113年5月</a>。基隆市簡表：<a href="https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf">114年7月17日核定</a>。</p>
        </article>
      ) : null}
      <p class="review-status">{reviewText(scenario.cardId, ui)}</p>
      <p>{ui === "en" ? t("guide.intro", ui) : `${scenario.hint}。${t("guide.intro", ui)}`}</p>
      <CardPlain
        id={scenario.cardId}
        locale={locale}
        plainDefault={plainDefault}
        sourceText={steps.map((step) => step.text).join("")}
        lines={steps.flatMap((step) => plainLines(step.text))}
      />
      <h3>{t("scenario.steps", ui)}</h3>
      <ol class="steps">
        {steps.map((step, index) => (
          <li key={step.text}>
            <span class="step-num">{index + 1}</span>
            <CitedPassage
              locale={locale}
              quoteKey={card.id + "#" + index}
              text={step.text}
              source={step.source}
              page={step.page}
              url={step.url}
            />
          </li>
        ))}
      </ol>
      <CompanionQuotes locale={locale} cardId={card.id} />
      <p class="muted">{t("guide.source", ui)}{[...new Set(steps.map((step) => step.source))].join("、")}。<a href={steps[0].url}>{t("quote.sourceLink", ui)}</a></p>
      {card.note ? <p class="muted">{card.note}</p> : null}
      {scenario.id === "typhoon" ? (
        <article class="card stack" id="flood-answer">
          <h3>這個位置的淹水潛勢</h3>
          {!here ? <p>先定位或選一個位置，才能對照官方淹水潛勢圖。</p> : <p>{floodSummary(flood)}</p>}
          <p class="muted">官方避難收容清冊沒有標示哪一處地勢比較高。下面優先列出適用災害含「水災」的官方收容處所。</p>
          <p class="muted">
            連線時請看官方即時資訊：
            <a href="https://fhy.wra.gov.tw/fhyv2/">水利署防災資訊網</a>
            {" "}
            <a href="https://www.cwa.gov.tw/">中央氣象署</a>
            。這裡只提供連結，不抓取那些網頁的內容。
          </p>
          <h3>相關官方示警</h3>
          {!county ? <p>選好縣市後，才能列出點名該縣市的淹水、道路封閉或水庫放流示警。</p> : null}
          {county && !floodNotice.length ? <p>目前沒有點名{county}、而且和淹水、道路封閉或水庫放流相關的生效示警。文字若有，會照官方原文顯示。</p> : null}
          {floodNotice.slice(0, 6).map((alert) => (
            <div class="quote" key={alert.id}>
              <strong>{alert.title}</strong>
              <p>{alert.description}</p>
              <p class="muted">來源：{alert.sender || "民生示警公開資料平台"}。發布時間：{alert.sent}。</p>
            </div>
          ))}
          {!online ? <p class="muted">現在離線。上面若有示警，是上次連線時留下的資料，不是即時資料。</p> : null}
        </article>
      ) : null}
      {scenario.id === "outage" ? (
        <p class="card">供水站清冊的狀態是下載當下的資料。多數站點平時未開設，不能當成現在已經可以取水。開設與否以現場與自來水事業單位公告為準。沒有官方座標的站點只供搜尋。<a href="https://web.water.gov.tw/wateroff/">台灣自來水公司停水與臨時供水站查詢</a>　<a href="https://twmc.water.gov.taipei/twm2/twdmap/supply.html">臺北自來水事業處緊急取水站</a></p>
      ) : null}
      {scenario.radio ? (
        <button class="primary" onClick={() => {
          location.hash = "#/guide";
          requestAnimationFrame(() => document.getElementById("card-radio")?.scrollIntoView({ block: "start" }));
        }}>
          <Icon name="guide" size={20} />
          看收音機怎麼聽
        </button>
      ) : null}
      <button onClick={() => {
        location.hash = "#/guide";
        const target = scenario.cardId;
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: "start" }));
      }}>
        <Icon name="guide" size={20} />
        看完整說明
      </button>
    </section>
  );
}

function PlaceScreen({ place, here, onBack, onCopy, onOpen }) {
  if (!place) {
    return (
      <section class="stack">
        <button class="back-link" onClick={onBack}><Icon name="map" size={18} />回附近</button>
        <p class="card">找不到這個地點。可能還沒下載資料，或這個點沒有官方座標。</p>
      </section>
    );
  }
  const located = here && Number.isFinite(place.lat) && Number.isFinite(place.lon)
    ? nearest([place], here.lat, here.lon, 1)[0]
    : place;
  return (
    <section class="stack">
      <button class="back-link" onClick={onBack}><Icon name="map" size={18} />回附近</button>
      <article class="card">
        <span class={"place-badge " + (place.type || "")}>{layerLabel(place.type) || "地點"}</span>
        <h2 class="place-title">{place.name}</h2>
        {located?.meters != null ? <p class="place-walk">{travelLine(located)}</p> : null}
        <p>{place.address || "官方清單未列地址"}</p>
        {place.type === "hospitals" && (place.hazards || place.grade) ? <p>緊急醫療能力：{place.hazards || place.grade}</p> : null}
        {place.type === "water" && place.grade ? <p>{place.grade}</p> : null}
        {place.type === "water" ? <p>平時未開設或尚未啟動的站點，不能當成現在已經可以取水。</p> : null}
        {!Number.isFinite(place.lat) || !Number.isFinite(place.lon) ? <p>沒有可標示的官方座標，只供搜尋。</p> : null}
        <div class="place-actions">
          {Number.isFinite(place.lat) && Number.isFinite(place.lon) ? (
            <button class="primary" onClick={() => { location.hash = "#/walk/" + place.id; }}>帶我去</button>
          ) : null}
          <button onClick={() => onCopy(place)}><Icon name="copy" size={18} />複製地址</button>
          {Number.isFinite(place.lat) && Number.isFinite(place.lon) ? (
            <button onClick={() => onOpen(place)}><Icon name="external" size={18} />用其他地圖開啟</button>
          ) : null}
        </div>
        <PlaceMeta place={place} />
      </article>
    </section>
  );
}

function MapSheet({ snap, children }) {
  return (
    <div class="map-sheet" data-snap={snap} role="dialog" aria-label="附近與地點">
      {children}
    </div>
  );
}

function ReadyPanel({ ready, manifest, family, persistState, estimate, county, updateDiff, onUpdate, onPrint, onPersist, progress, tierState, optionalReady }) {
  const [checks, setChecks] = useState(null);
  useEffect(() => {
    let cancel = false;
    (async () => {
      const cache = await caches.open("offline-prep-data");
      const root = await detectDataRoot();
      const handbookRoot = await detectHandbookRoot();
      const books = manifest?.handbooks || [];
      let handbookOk = books.length > 0;
      for (const book of books) {
        const hit = await cache.match(handbookRoot + (book.file || ""));
        if (!hit) handbookOk = false;
      }
      const pack = (manifest?.basemap?.counties || []).find((item) => item.county === county);
      const baseHit = pack ? await cache.match(root + pack.path) : null;
      const familyOk = Object.values(family || {}).some((value) => String(value || "").trim());
      if (!cancel) {
        setChecks({
          first: !!ready && !!manifest?.version,
          core: !!tierState?.core,
          optional: !!optionalReady,
          basemap: !!baseHit,
          handbook: handbookOk,
          family: familyOk,
          persist: persistState === "已持久保存",
        });
      }
    })().catch(() => {});
    return () => { cancel = true; };
  }, [ready, manifest, family, persistState, county, tierState, optionalReady]);
  const updated = localStorage.getItem("offline-prep-updated-at") || manifest?.generatedAt || "尚未下載";
  const rows = [
    ["first", t("ready.first")],
    ["core", t("ready.core")],
    ["optional", t("ready.optional")],
    ["basemap", county ? `本縣市底圖（${county}）` : "本縣市底圖"],
    ["handbook", "手冊"],
    ["family", "家庭卡"],
    ["persist", "持久保存"],
  ];
  return (
    <section class="card stack">
      <h2>{t("ready.title")}</h2>
      <ul class="ready-list">
        {rows.map(([key, label]) => (
          <li key={key}>{checks?.[key] ? "✓" : "–"} {label}</li>
        ))}
      </ul>
      <p>儲存用量：{estimate || "尚未估算"}</p>
      <p>儲存狀態：{persistState}</p>
      <p class="muted">{persistExplanation(isIos(navigator.userAgent))}</p>
      <p>上次更新：{formatWhen(updated)}</p>
      <p>資料版本：{manifest?.version || "尚未下載"}</p>
      {manifest?.generatedAt ? <p>資料日期：{formatWhen(manifest.generatedAt)}</p> : null}
      <button class="primary" onClick={onUpdate} disabled={!!progress}>更新資料</button>
      {persistState === "已持久保存" ? null : <button onClick={onPersist}>請求持久保存</button>}
      {progress ? <p>正在更新 {progress.label}（{progress.done}/{progress.total}）</p> : null}
      {updateDiff ? <p role="status">{updateDiff}</p> : null}
      <button onClick={onPrint}>產生並列印附近一頁紙</button>
      <p class="muted">一頁紙在這支手機產生，列出附近避難、防空、AED、醫院、家庭卡與警報說明。</p>
      {manifest?.supplyGaps?.length ? (
        <details>
          <summary>尚未收錄的官方清冊（{manifest.supplyGaps.length}）</summary>
          <ul>{manifest.supplyGaps.map((gap) => <li key={gap.county + gap.topic}>{gap.county} {gap.topic}：{gap.reason}</li>)}</ul>
        </details>
      ) : null}
    </section>
  );
}

function More({ manifest, family, onFamily, theme, setTheme, persistState, estimate, installEvent, onDownloadCounty, onDownload, countyBytes, coreBytes, packReady, onDownloadFaults, faultReady, onDownloadGas, gasReady, onDownloadFlood650, flood650Ready, onDownloadTsunami, tsunamiReady, onDownloadNuclear, nuclearReady, largeText, setLargeText, highContrast, setHighContrast, easyMode, setEasyMode, elderMode, setElderMode, onPrint, onImportBasemap, updateDiff, ready, counties, defaultCounty, onExportFamily, onExportCounty, onImport, shareStatus, locale, onLocale }) {
  const [keepFamily, setKeepFamily] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removeDone, setRemoveDone] = useState("");
  const [packCounty, setPackCounty] = useState(defaultCounty || "");
  useEffect(() => {
    if (!packCounty && defaultCounty) setPackCounty(defaultCounty);
  }, [defaultCounty, packCounty]);
  async function removeOffline() {
    const savedFamily = keepFamily ? await idbGet("family") : null;
    await idbClear();
    localStorage.removeItem("offline-prep-has-data");
    localStorage.removeItem("offline-prep-county");
    localStorage.removeItem("offline-prep-first-ms");
    if (savedFamily) await idbSet("family", savedFamily);
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.map((reg) => reg.unregister()));
    setRemoveDone(
      keepFamily
        ? "已移除離線資料、快取，並解除 Service Worker。家庭緊急卡仍保留在這支手機。"
        : "已移除離線資料、快取、家庭緊急卡，並解除 Service Worker。",
    );
    setConfirmRemove(false);
  }

  return (
    <section class="stack">
      <article class="card stack">
        <h2>家庭應變計畫</h2>
        <p>只存在這支手機，不會上傳。請另外寫在紙上，因為手機可能沒電。</p>
        <p class="muted">{familyHasContent(family) ? "已有寫下的內容，可以繼續填。每一家分開記。" : "還沒填。可以先記自己家，也可以另記爸媽家。"}</p>
        <button class="primary" onClick={() => { location.hash = "#/family"; }}>打開家庭應變計畫</button>
        <button onClick={() => { location.hash = "#/checkin"; }}>報平安簡訊</button>
        <button onClick={() => { location.hash = "#/poster"; }}>印村里海報</button>
        <div class="row no-print">
          <button onClick={onExportFamily}>匯出並分享家庭緊急卡</button>
          <label class="btn">
            匯入分享檔
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
          </label>
          <button onClick={() => window.print()}>列印</button>
        </div>
        <p class="muted">匯出檔含 SHA-256。另一支手機匯入時會核對雜湊，不符就不寫入。</p>
        {shareStatus ? <p class="share-status" role="status">{shareStatus}</p> : null}
      </article>

      <article class="card stack no-print">
        <h2>分享給旁邊的人</h2>
        <p>沒有網路時，把離線包傳給旁邊的手機。匯入會核對 SHA-256。</p>
        <button class="primary" onClick={() => { location.hash = "#/share"; }}>打開分享</button>
      </article>

      <article class="card stack no-print">
        <h2>離線資料</h2>
        <p>{packReady ? "已可離線" : "線上模式，尚未離線"}</p>
        <p class="muted">全國資料和選用圖層可以之後再下載。第一次開啟不會自動下載。</p>
        <button id="offline-download" class="primary" onClick={onDownloadCounty}>{countyBytes ? `下載縣市離線包（約 ${Math.round(countyBytes / 1024)} KB）` : "下載縣市離線包"}</button>
        <button onClick={onDownload}>{coreBytes ? `下載全國資料（約 ${Math.round(coreBytes / 1024)} KB）` : "下載全國資料"}</button>
      </article>

      <article class="card stack no-print">
        <h2>進階</h2>
        <p>Meshtastic 是實驗功能。需要另外的 LoRa 裝置，而且只在支援網頁藍牙的瀏覽器可用。</p>
        <button onClick={() => { location.hash = "#/mesh"; }}>打開 Meshtastic 短訊</button>
      </article>

      <article class="card stack no-print">
        <h2>縣市資料包</h2>
        <p class="muted">只打包所選縣市的地點，方便在網路不穩時用檔案傳到另一支手機。匯入會先核對雜湊。</p>
        <label class="field">
          縣市
          <select value={packCounty} onChange={(e) => setPackCounty(e.target.value)} disabled={!ready}>
            <option value="">請選擇</option>
            {(counties || []).map((county) => <option key={county} value={county}>{county}</option>)}
          </select>
        </label>
        <button class="primary" onClick={() => onExportCounty(packCounty)} disabled={!ready || !packCounty}>匯出並分享此縣市包</button>
        <label class="btn">
          匯入縣市包所附底圖
          <input type="file" accept=".pmtiles,application/octet-stream" hidden onChange={(e) => e.target.files?.[0] && onImportBasemap(e.target.files[0])} />
        </label>
        <p class="muted">縣市包會帶上手冊逐字摘錄、指引卡與警報說明。若匯出前已下載該縣市底圖，包內會記下底圖雜湊，底圖檔需另外傳送。家庭應變計畫只有在家庭計畫頁勾選同意時才會放入。</p>
      </article>

      <article class="card stack no-print">
        <h2>資料與安裝</h2>
        <p>App 版本：{APP_VERSION}</p>
        <p>資料版本：{manifest?.version || "尚未下載"}</p>
        <p class="muted">更新程式不會刪除已下載的離線資料與避難包清單。</p>
        <p>產生時間：{manifest?.generatedAt || "—"}</p>
        {manifest?.generatedAt ? <p>資料已產出 {Math.floor(daysSince(manifest.generatedAt))} 天。{daysSince(manifest.generatedAt) > (manifest.staleAfterDays || 180) ? "已超過建議更新期限，請以官方最新公告為準。" : "尚未超過 180 天的建議更新期限。"}</p> : null}
        <p>{estimate}</p>
        <p>儲存狀態：{persistState}</p>
        <p class="muted">{persistExplanation(isIos(navigator.userAgent))}</p>
        {manifest?.generatedAt ? <p>資料日期：{formatWhen(manifest.generatedAt)}</p> : null}
        {manifest ? <p>核心資料約 {(manifest.totalDataBytes / 1048576).toFixed(1)} MB（不含詳細底圖）。</p> : null}
        {manifest?.optionalDataBytes ? <p>選用下載約 {(manifest.optionalDataBytes / 1048576).toFixed(1)} MB：活動斷層地質敏感區、中油加油站、淹水 650 毫米圖層、適用海嘯的收容處所、核安疏散文字。斷層圖層是範圍，不是斷層線。海嘯收容處所不是潛勢區。核安資料是文字，地圖不畫路線。</p> : null}
        {manifest?.hospitals ? <p>急救責任醫院 {manifest.hospitals.listCount || 0} 家，其中 {manifest.hospitals.withPoint || 0} 家有官方座標，其餘保留地址供搜尋。</p> : null}
        {manifest?.epz ? <p>核安計畫區村里 {manifest.epz.count || 0} 個，由公告名單套疊村里界產生。</p> : null}
        {manifest?.basemap ? (
          <p>離線底圖另計：全國概覽約 {(manifest.basemap.overview.bytes / 1048576).toFixed(1)} MB，各縣市約 1–23 MB，需在地圖頁另行下載。{manifest.basemap.light ? ` 全國輕量底圖約 ${(manifest.basemap.light.bytes / 1048576).toFixed(1)} MB，只有國道、省道和行政區界。` : ""}</p>
        ) : null}
        <button onClick={onDownload}>更新全國資料</button>
        {updateDiff ? <p role="status">{updateDiff}</p> : null}
        <button onClick={() => { location.hash = "#/ready"; }}>打開離線準備檢查</button>
        <button onClick={onPrint}>產生並列印附近一頁紙</button>
        {manifest?.optionalFiles?.length ? (
          <button onClick={onDownloadFaults}>{faultReady ? "已保存斷層敏感區圖層" : "下載選用的斷層敏感區圖層"}</button>
        ) : null}
        <button onClick={onDownloadGas}>{gasReady ? "已保存中油加油站" : "下載選用的中油加油站"}</button>
        <button onClick={onDownloadFlood650}>{flood650Ready ? "已保存淹水 650 毫米圖層" : "下載選用的淹水 650 毫米圖層"}</button>
        <button onClick={onDownloadTsunami}>{tsunamiReady ? "已保存適用海嘯的收容處所" : "下載選用的適用海嘯收容處所"}</button>
        <button onClick={onDownloadNuclear}>{nuclearReady ? "已保存核安疏散文字" : "下載選用的核安疏散文字"}</button>
        <p class="muted">中油加油站只含官方開放資料裡的自營站與加盟站，不是全部品牌。</p>
        <p class="muted">適用海嘯的收容處所不是海嘯潛勢區。核安疏散文字沒有官方路線圖資，所以地圖不畫線。</p>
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
        <label class="row"><input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} /> 字再大一點</label>
        <label class="row"><input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} /> 高對比</label>
        <label class="row"><input type="checkbox" checked={easyMode} onChange={(e) => { setEasyMode(e.target.checked); if (e.target.checked) location.hash = "#/home"; }} /> 簡易首頁</label>
        <label class="row"><input type="checkbox" checked={!!elderMode} onChange={(e) => setElderMode(e.target.checked)} /> 長輩模式</label>
        <p class="muted">長輩模式會把字放大，指引卡預設改成簡單版。簡單版只把官方原文拆成短句，未審閱。</p>
        <LanguagePicker locale={locale || "zh-TW"} onChange={onLocale} />
        <button onClick={() => { location.hash = "#/privacy"; }}>{t("privacy.link", uiLocale(locale || "zh-TW"))}</button>
        <CoverageTable locale={locale || "zh-TW"} />
      </article>

      <article class="card stack no-print" id="remove-offline">
        <h2>移除離線資料／解除安裝</h2>
        <p>這會刪除已下載的資料包、地圖快取與本機資料庫，並解除 Service Worker。完成後若要再用，需要重新連線下載。</p>
        <fieldset class="choice">
          <legend>家庭緊急卡</legend>
          <label class="row">
            <input type="radio" name="family-keep" checked={keepFamily} onChange={() => setKeepFamily(true)} />
            保留家庭緊急卡
          </label>
          <label class="row">
            <input type="radio" name="family-keep" checked={!keepFamily} onChange={() => setKeepFamily(false)} />
            一併刪除家庭緊急卡
          </label>
        </fieldset>
        {!confirmRemove ? (
          <button class="danger" onClick={() => setConfirmRemove(true)}>移除離線資料</button>
        ) : (
          <div class="stack">
            <p role="alert">
              確定移除？避難包清單也會一併清除。
              {keepFamily ? " 家庭緊急卡會保留。" : " 家庭緊急卡也會刪除，且無法復原。"}
            </p>
            <div class="row">
              <button class="danger" onClick={removeOffline}>確認移除</button>
              <button onClick={() => setConfirmRemove(false)}>取消</button>
            </div>
          </div>
        )}
        {removeDone ? <p role="status">{removeDone}</p> : null}
        <h3>從主畫面移除 App</h3>
        <p>iPhone：回到主畫面，長按「DaiOne」圖示，點「移除 App」，再選「從主畫面移除」或「刪除 App」。</p>
        <p>Android：長按「DaiOne」圖示，選「解除安裝」或「移除」。若是 Chrome 安裝的應用程式，也可到系統設定的應用程式清單移除。</p>
        <p class="muted">只移除主畫面圖示不會自動清掉瀏覽器裡已下載的資料。若要清資料，請先用上面的「移除離線資料」。</p>
      </article>

      <article class="card">
        <h2>來源與授權</h2>
        <p>開放資料依政府資料開放授權條款第 1 版使用，並標示原資料提供機關。手冊 PDF 為官方公開檔，授權待查證，本庫提供原檔與逐字摘錄。</p>
        <p>淹水潛勢僅供防災整備，不得作為土地使用管制依據。</p>
          {manifest?.basemap ? (
            <>
              <p>離線道路與地名底圖：{manifest.basemap.agency}，{manifest.basemap.title}，資料集 {manifest.basemap.datasetId}，{manifest.basemap.license}。由官方 MBTiles 裁切，未使用 WMTS。</p>
              {manifest.basemap.light ? <p>全國輕量底圖：{manifest.basemap.light.agency}，{manifest.basemap.light.title}，資料集 {manifest.basemap.light.datasetId}，{manifest.basemap.light.license}。{manifest.basemap.light.note}</p> : null}
            </>
          ) : null}
        {manifest?.supplyGaps?.length ? (
          <div>
            <h3>配售、供水與加油站的資料缺口</h3>
            <ul>
              {manifest.supplyGaps.map((gap) => <li key={gap.county + gap.topic}>{gap.county} {gap.topic}：{gap.reason}</li>)}
            </ul>
          </div>
        ) : null}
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

function findPlace(bundle, id) {
  if (!bundle || !id) return null;
  for (const [key] of LAYERS) {
    const rec = (bundle[key + ".json"]?.records || []).find((r) => r.id === id);
    if (rec) return { ...rec, type: rec.type || key };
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
