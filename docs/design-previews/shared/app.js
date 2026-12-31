(function () {
  const D = window.DESIGN_DATA;
  const dir = document.body.dataset.dir;
  const root = document.getElementById("app");
  const KEY = "daione-design-kit-" + dir;

  const icons = {
    alert: '<path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v5"/><path d="M12 17.2v.2"/>',
    quake: '<path d="M3 12h3l2-5 3 10 2-6 2 3h6"/>',
    power: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    rain: '<path d="M7 15a4 4 0 0 1 .4-8 5.5 5.5 0 0 1 10.4 1.6A3.5 3.5 0 0 1 17 15H7Z"/><path d="M8 18v2M12 18v3M16 18v2"/>',
    bag: '<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
    atom: '<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="4"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(120 12 12)"/>',
    chat: '<path d="M5 6h14v9H9l-4 3V6Z"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.2"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M7 10v9h10v-9"/>',
    map: '<path d="M4 6.5 9 4.5l6 2 5-2v13l-5 2-6-2-5 2v-13Z"/><path d="M9 4.5v13M15 6.5v13"/>',
    check: '<path d="M5 12.5 9.5 17 19 7"/>',
    more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
    shelter: '<path d="M4 11 12 4l8 7v9H4v-9Z"/><path d="M10 20v-6h4v6"/>',
    medical: '<path d="M12 5v14M5 12h14"/>',
    supply: '<path d="M8 4h8v4H8z"/><path d="M7 8h10l1 12H6L7 8Z"/>',
    list: '<path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    phone: '<path d="M7 3.8h3.2l1 4.2-2 1.2a12 12 0 0 0 5.6 5.6l1.2-2 4.2 1V17a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 5 6a2 2 0 0 1 2-2.2Z"/>',
  };

  function icon(name) {
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || icons.pin) + "</svg>";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function kitState() {
    let state = {};
    try { state = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { state = {}; }
    if (!Object.keys(state).length) {
      state = { bag: true, food: true, light: true };
      localStorage.setItem(KEY, JSON.stringify(state));
    }
    return state;
  }
  function saveKit(state) { localStorage.setItem(KEY, JSON.stringify(state)); }

  function parse() {
    const raw = (location.hash || "#/home").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    return { name: parts[0] || "home", id: parts[1] || "" };
  }

  function go(hash) { location.hash = hash; }

  function tabs(active) {
    const items = [
      ["home", "首頁", "home"],
      ["map", "附近", "map"],
      ["kit", "準備", "bag"],
      ["more", "更多", "more"],
    ];
    return '<nav class="tabs" aria-label="主要功能">' + items.map(function (it) {
      const on = it[0] === active ? " is-on" : "";
      return '<a class="tab' + on + '" href="#/' + it[0] + '">' + icon(it[2]) + "<span>" + it[1] + "</span></a>";
    }).join("") + "</nav>";
  }

  function topbar(title, back) {
    return '<header class="top">' +
      (back ? '<a class="back" href="' + back + '">' + icon("back") + "<span>返回</span></a>" : '<span class="brand">厝邊平安</span>') +
      (title ? "<h1>" + esc(title) + "</h1>" : "") +
      "</header>";
  }

  function placeLine(p) {
    return esc(p.walk) + " · " + esc(p.dir);
  }

  function placeCard(p, primary) {
    return '<a class="place' + (primary ? " is-primary-card" : "") + '" href="#/place/' + p.id + '">' +
      '<span class="place-kind">' + icon(p.cat === "medical" ? "medical" : p.cat === "supply" ? "supply" : "shelter") + esc(p.kind) + "</span>" +
      "<strong>" + esc(p.name) + "</strong>" +
      '<span class="place-walk">' + placeLine(p) + "</span>" +
      '<span class="place-addr">' + esc(p.address) + "</span>" +
      "</a>";
  }

  function mapSvg(cat) {
    const ids = D.lists[cat].slice(0, 3);
    const slots = {
      shelter: [[214, 70], [168, 132], [148, 228]],
      medical: [[148, 96], [262, 72], [78, 58]],
      supply: [[206, 92], [248, 64], [118, 48]],
    };
    const me = [196, 156];
    const marks = ids.map(function (id, i) {
      const c = slots[cat][i];
      const p = D.places[id];
      return '<g class="mark mark-' + p.cat + '"><circle cx="' + c[0] + '" cy="' + c[1] + '" r="16"/><text x="' + c[0] + '" y="' + (c[1] + 5) + '">' + (i + 1) + "</text></g>";
    }).join("");
    return '<svg class="map" viewBox="0 0 390 320" role="img" aria-label="附近簡圖，標出最近的幾個地方">' +
      '<rect width="390" height="320" class="map-bg"/>' +
      '<rect x="118" y="168" width="168" height="118" rx="8" class="map-park"/>' +
      '<text x="202" y="232" class="map-label">大安森林公園</text>' +
      '<path d="M0 118 H390" class="map-road"/>' +
      '<path d="M0 78 H390" class="map-road thin"/>' +
      '<path d="M92 0 V320" class="map-road"/>' +
      '<path d="M248 0 V320" class="map-road thin"/>' +
      '<text x="28" y="110" class="map-street">信義路</text>' +
      '<text x="18" y="200" class="map-street">新生南路</text>' +
      '<circle cx="' + me[0] + '" cy="' + me[1] + '" r="8" class="map-me"/>' +
      '<text x="' + (me[0] + 16) + '" y="' + (me[1] + 24) + '" class="map-you">你在這裡</text>' +
      marks +
      "</svg>";
  }

  function home() {
    const kit = kitState();
    const left = D.kit.filter(function (it) { return !kit[it.id]; }).length;
    const scenarios = D.scenarios.map(function (s) {
      return '<a class="scenario" href="#/go/' + s.id + '">' + icon(s.icon) +
        '<span class="scenario-text"><strong>' + esc(s.title) + "</strong><small>" + esc(s.hint) + "</small></span></a>";
    }).join("");
    return topbar("", "") +
      '<main class="page">' +
      '<p class="here">' + icon("pin") + esc(D.here) + "</p>" +
      '<p class="quiet">這不是官方警報。緊急時請聽警報和現場人員指示。</p>' +
      "<h2 class=\"ask\">發生什麼事？</h2>" +
      '<a class="primary" href="#/map">' + icon("pin") + "<span>附近可以去哪</span></a>" +
      '<div class="scenarios">' + scenarios + "</div>" +
      '<a class="ready" href="#/kit">' + icon("bag") + "<span>避難包還有 " + left + " 項沒準備</span></a>" +
      "</main>" + tabs("home");
  }

  function scenario(id) {
    const g = D.guides[id] || D.guides.air;
    const nearId = D.nearest[id];
    const near = nearId ? D.places[nearId] : null;
    const steps = g.steps.map(function (st, i) {
      const cite = /^\d+$/.test(st.page) ? esc(st.source) + " · 第 " + esc(st.page) + " 頁" : esc(st.source) + " · " + esc(st.page);
      return '<li><span class="num">' + (i + 1) + "</span><div><p>" + esc(st.text) + "</p><small>" + cite + "</small></div></li>";
    }).join("");
    return topbar(g.title, backHash || "#/home") +
      '<main class="page">' +
      "<h2>" + esc(g.now) + "</h2>" +
      '<p class="lead">' + (near ? "先到最近能去的地方，再照下面的步驟做。" : "先照下面的步驟做。") + "</p>" +
      (near ? "<h2>最近能去哪</h2>" + placeCard(near, true) +
        '<a class="primary" href="#/place/' + near.id + '">' + icon("pin") + "<span>帶我去最近的地方</span></a>" : "") +
      "<h2>照這幾步做</h2>" +
      '<ol class="steps">' + steps + "</ol>" +
      '<a class="secondary" href="#/guide/' + id + '">' + icon("list") + "<span>看完整說明</span></a>" +
      "</main>" + tabs("home");
  }

  function guide(id) {
    const g = D.guides[id] || D.guides.air;
    return topbar("完整說明", backHash || ("#/go/" + id)) +
      '<main class="page">' +
      "<h2>" + esc(g.title) + "</h2>" +
      g.full.map(function (t) { return "<p class=\"quote\">" + esc(t) + "</p>"; }).join("") +
      '<p class="quiet">以上依官方手冊整理，現場仍以警報和人員指示為準。</p>' +
      "</main>" + tabs("home");
  }

  var sheetOpen = true;
  var cat = "shelter";
  var advanced = false;
  var trail = ["#/home"];
  var backHash = "#/home";

  function mapPage() {
    const ids = D.lists[cat];
    const label = { shelter: "躲避", medical: "醫療", supply: "補給" }[cat];
    const chips = [["shelter", "躲避", "shelter"], ["medical", "醫療", "medical"], ["supply", "補給", "supply"]].map(function (c) {
      return '<button type="button" class="chip' + (cat === c[0] ? " is-on" : "") + '" data-cat="' + c[0] + '">' + icon(c[2]) + "<span>" + c[1] + "</span></button>";
    }).join("");
    const list = ids.map(function (id, i) {
      return '<div class="sheet-row"><span class="badge">' + (i + 1) + "</span>" + placeCard(D.places[id], i === 0) + "</div>";
    }).join("");
    return topbar("附近", backHash || "#/home") +
      '<main class="page map-page">' +
      '<p class="ask-sm">地圖上要看什麼</p>' +
      '<div class="chips">' + chips + "</div>" +
      mapSvg(cat) +
      '<button type="button" class="secondary" id="sheet-toggle">' + icon(sheetOpen ? "close" : "list") + "<span>" + (sheetOpen ? "收起附近清單" : "打開附近清單") + "</span></button>" +
      (sheetOpen ? '<section class="sheet" aria-label="附近清單"><h2>最近的' + label + "</h2>" + list +
        '<button type="button" class="secondary" id="adv-toggle">' + icon("map") + "<span>地圖上還可以看什麼</span></button>" +
        (advanced ? '<div class="adv"><p>這些平常先不用打開。</p><button type="button" class="chip">淹水的範圍</button><button type="button" class="chip">核子事故要離開的範圍</button><button type="button" class="chip">斷層經過的地方</button></div>' : "") +
        "</section>" : "") +
      "</main>" + tabs("map");
  }

  function place(id) {
    const p = D.places[id] || D.places["air-1"];
    const open = sessionStorage.getItem("dir-" + dir) === p.id;
    return topbar(p.kind, backHash || "#/map") +
      '<main class="page">' +
      "<h2 class=\"place-title\">" + esc(p.name) + "</h2>" +
      '<p class="place-walk big">' + placeLine(p) + "</p>" +
      "<p>" + esc(p.address) + "</p>" +
      "<p>" + esc(p.detail) + "</p>" +
      '<p class="quiet">' + esc(p.note) + "</p>" +
      (p.phone ? '<a class="secondary" href="tel:' + esc(p.phone.replace(/[^\d+]/g, "")) + '">' + icon("phone") + "<span>打電話 " + esc(p.phone) + "</span></a>" : "") +
      '<button type="button" class="primary" id="show-dir">' + icon("pin") + "<span>看走路方向</span></button>" +
      (open ? '<div class="dirbox"><p>從你現在的位置' + esc(p.dir) + "走，" + esc(p.walk).replace("走路", "") + "。</p><p>目的地：" + esc(p.address) + "。</p><p>到了以後，找現場標示，並聽從工作人員。</p></div>" : "") +
      '<a class="secondary" href="#/map">' + icon("map") + "<span>回到附近清單</span></a>" +
      "</main>" + tabs("map");
  }

  function kit() {
    const state = kitState();
    const left = D.kit.filter(function (it) { return !state[it.id]; });
    let group = "";
    const rows = D.kit.map(function (it) {
      const head = it.group !== group ? '<h2>' + esc(it.group) + "</h2>" : "";
      group = it.group;
      const on = !!state[it.id];
      return head + '<button type="button" class="kit-row' + (on ? " is-on" : "") + '" data-kit="' + it.id + '">' +
        icon(on ? "check" : "bag") + "<span>" + esc(it.label) + "</span><em>" + (on ? "已準備" : "還沒準備") + "</em></button>";
    }).join("");
    return topbar("避難包", backHash || "#/home") +
      '<main class="page">' +
      "<p>已準備 " + (D.kit.length - left.length) + " 項，還有 " + left.length + " 項。</p>" +
      '<p class="quiet">項目依全民國防應變手冊第 8、9 頁。每半年檢查一次。</p>' +
      (left.length ? '<button type="button" class="primary" id="kit-next">' + icon("check") + "<span>勾選下一項：" + esc(left[0].label) + "</span></button>" : '<p class="primary-note">這些都準備好了。</p>') +
      rows +
      "</main>" + tabs("kit");
  }

  function more() {
    return topbar("更多", backHash || "#/home") +
      '<main class="page">' +
      '<section class="card"><h2>離線資料</h2><p>離線資料已備妥。沒有網路時，仍可查看附近地點和說明。</p><p>資料更新日期：2026年12月31日</p></section>' +
      '<section class="card"><h2>使用說明</h2><p>本服務提供平時準備和緊急時的參考，不能取代官方警報。</p><p>遇到緊急狀況，請依警報聲、國家級警報、村里廣播，以及警察、消防、民防人員的引導行動。</p><p>地圖和地點可能有誤差，請以現場標示和官方公告為準。</p></section>' +
      '<section class="card"><h2>附近其他單位</h2>' +
      D.morePlaces.map(function (p) { return "<p><strong>" + esc(p.name) + "</strong><br>" + esc(p.meta) + "<br>電話 " + esc(p.phone) + "</p>"; }).join("") +
      "</section>" +
      '<section class="card"><h2>文字大小</h2><p>請用手機本身的字體大小設定。這個畫面會跟著放大，按鈕和文字會換行，不會被切掉。</p></section>' +
      "</main>" + tabs("more");
  }

  function render() {
    const now = location.hash || "#/home";
    if (trail[trail.length - 1] !== now) {
      if (trail.length > 1 && trail[trail.length - 2] === now) trail.pop();
      else trail.push(now);
    }
    backHash = trail.length > 1 ? trail[trail.length - 2] : "#/home";
    const r = parse();
    let html = "";
    if (r.name === "go") html = scenario(r.id || "air");
    else if (r.name === "guide") html = guide(r.id || "air");
    else if (r.name === "map") html = mapPage();
    else if (r.name === "place") html = place(r.id || "air-1");
    else if (r.name === "kit") html = kit();
    else if (r.name === "more") html = more();
    else html = home();
    root.innerHTML = html;
    bind();
    window.scrollTo(0, 0);
  }

  function bind() {
    root.querySelectorAll("[data-cat]").forEach(function (btn) {
      btn.addEventListener("click", function () { cat = btn.getAttribute("data-cat"); render(); });
    });
    const toggle = document.getElementById("sheet-toggle");
    if (toggle) toggle.addEventListener("click", function () { sheetOpen = !sheetOpen; render(); });
    const adv = document.getElementById("adv-toggle");
    if (adv) adv.addEventListener("click", function () { advanced = !advanced; render(); });
    const show = document.getElementById("show-dir");
    if (show) show.addEventListener("click", function () {
      const id = parse().id || "air-1";
      sessionStorage.setItem("dir-" + dir, id);
      render();
    });
    root.querySelectorAll("[data-kit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const state = kitState();
        const id = btn.getAttribute("data-kit");
        state[id] = !state[id];
        saveKit(state);
        render();
      });
    });
    const next = document.getElementById("kit-next");
    if (next) next.addEventListener("click", function () {
      const state = kitState();
      const item = D.kit.find(function (it) { return !state[it.id]; });
      if (item) { state[item.id] = true; saveKit(state); render(); }
    });
  }

  if (new URLSearchParams(location.search).get("text") === "200") {
    document.documentElement.classList.add("text-200");
  }
  window.addEventListener("hashchange", render);
  render();
})();
