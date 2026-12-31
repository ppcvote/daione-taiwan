#!/usr/bin/env python3
"""Simulate 1,000 residents and score DaiOne against the offline bundle.

This is a simulation, not a survey. Re-run from the repository root:

    python3 pipeline/eval_personas.py --label before

The random seed is fixed. Population weights come from the committed
extract of 內政部戶政司村里人口,民國 115 年 11 月.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from shapely.geometry import Point, shape
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
POP = ROOT / "docs" / "evaluation" / "population-11511-villages.csv"
OUT = ROOT / "docs" / "evaluation"
SEED = 20261231
N = 1000

# Straight-line distance is multiplied by this detour factor before converting
# to walking time. Adult pace 80 m/min; age 65+ or mobility limit 50 m/min.
DETOUR = 1.3
WALK_ADULT_M_PER_MIN = 80
WALK_SLOW_M_PER_MIN = 50

COUNTIES = [
    "新北市", "臺北市", "桃園市", "臺中市", "臺南市", "高雄市",
    "宜蘭縣", "新竹縣", "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣",
    "屏東縣", "臺東縣", "花蓮縣", "澎湖縣", "基隆市", "新竹市", "嘉義市",
    "金門縣", "連江縣",
]
ISLANDS = {"澎湖縣", "金門縣", "連江縣"}
NUCLEAR_COUNTIES = {"新北市", "基隆市", "屏東縣", "臺北市"}

# Documented simulation assumptions, not official rates.
PHONE_P = [("ios", 0.48), ("android", 0.42), ("lowend", 0.10)]
LANG_P = [("comfortable", 0.78), ("plain", 0.17), ("limited", 0.05)]


def haversine_m(lon1, lat1, lons, lats):
    r = 6371000.0
    p1 = math.radians(lat1)
    p2 = np.radians(lats)
    dphi = np.radians(lats - lat1)
    dlmb = np.radians(lons - lon1)
    a = np.sin(dphi / 2) ** 2 + math.cos(p1) * np.cos(p2) * np.sin(dlmb / 2) ** 2
    return 2 * r * np.arcsin(np.minimum(1.0, np.sqrt(a)))


def load_points(path, usable=None):
    payload = json.loads(path.read_text(encoding="utf-8"))
    records = payload["records"] if isinstance(payload, dict) else payload
    kept = []
    for rec in records:
        if rec.get("x") is None or rec.get("y") is None:
            continue
        if usable and not usable(rec):
            continue
        kept.append(rec)
    if not kept:
        return [], np.array([]), np.array([])
    lons = np.array([float(r["x"]) for r in kept])
    lats = np.array([float(r["y"]) for r in kept])
    return kept, lons, lats


def nearest(lon, lat, lons, lats):
    if len(lons) == 0:
        return None, None
    dist = haversine_m(lon, lat, lons, lats)
    idx = int(np.argmin(dist))
    return idx, float(dist[idx])


def walk_minutes(meters, slow):
    pace = WALK_SLOW_M_PER_MIN if slow else WALK_ADULT_M_PER_MIN
    return (meters * DETOUR) / pace


def weighted_choice(rng, items, weights):
    weights = np.asarray(weights, dtype=float)
    total = weights.sum()
    if total <= 0:
        return items[int(rng.integers(0, len(items)))]
    pick = rng.random() * total
    acc = 0.0
    for item, weight in zip(items, weights):
        acc += weight
        if pick <= acc:
            return item
    return items[-1]


def choice_p(rng, pairs):
    pick = rng.random()
    acc = 0.0
    for name, prob in pairs:
        acc += prob
        if pick <= acc:
            return name
    return pairs[-1][0]


def largest_remainder(shares, n):
    raw = {k: shares[k] * n for k in shares}
    base = {k: int(math.floor(v)) for k, v in raw.items()}
    left = n - sum(base.values())
    order = sorted(shares, key=lambda k: (raw[k] - base[k], shares[k]), reverse=True)
    for key in order[:left]:
        base[key] += 1
    return base


def load_population():
    rows = list(csv.DictReader(POP.open(encoding="utf-8")))
    by_county = defaultdict(list)
    county_pop = Counter()
    for row in rows:
        row["people"] = int(row["people"])
        for key in ("age_0_14", "age_15_39", "age_40_64", "age_65_plus"):
            row[key] = int(row[key])
        by_county[row["county"]].append(row)
        county_pop[row["county"]] += row["people"]
    return rows, by_county, county_pop


def load_villages():
    geo = json.loads((DATA / "boundary-village.geojson").read_text(encoding="utf-8"))
    by_code = {}
    for feat in geo["features"]:
        code = feat["properties"].get("VILLCODE")
        if not code or not feat.get("geometry"):
            continue
        geom = shape(feat["geometry"])
        if geom.is_empty:
            continue
        by_code[code] = {
            "geom": geom,
            "prep": prep(geom),
            "county": feat["properties"].get("COUNTYNAME"),
            "town": feat["properties"].get("TOWNNAME"),
            "village": feat["properties"].get("VILLNAME") or "",
        }
    return by_code


def sample_point(rng, geom):
    minx, miny, maxx, maxy = geom.bounds
    prepared = prep(geom)
    for _ in range(80):
        x = float(rng.uniform(minx, maxx))
        y = float(rng.uniform(miny, maxy))
        if prepared.contains(Point(x, y)):
            return x, y
    pt = geom.representative_point()
    return float(pt.x), float(pt.y)


def urban_rural(town):
    if town.endswith("鄉"):
        return "rural"
    if town.endswith("鎮"):
        return "rural"
    return "urban"


def dump_content():
    script = ROOT / "pipeline" / "eval_dump_content.mjs"
    subprocess.check_call(["node", str(script)])
    return json.loads((OUT / "content-inventory.json").read_text(encoding="utf-8"))


def content_items(bundle):
    items = []
    for card in bundle["QUICK_CARDS"]:
        for i, step in enumerate(card["steps"], 1):
            items.append({
                "id": f"{card['id']}#{i}",
                "kind": "quick-step",
                "title": card["title"],
                "text": step["text"],
                "source": step.get("source", ""),
                "page": step.get("page", ""),
                "chars": len(step["text"]),
            })
        if card.get("note"):
            items.append({
                "id": f"{card['id']}#note",
                "kind": "quick-note",
                "title": card["title"],
                "text": card["note"],
                "source": "",
                "page": "",
                "chars": len(card["note"]),
            })
    for card in bundle["ALERT_CARDS"]:
        if card.get("note"):
            items.append({
                "id": f"{card['id']}#note",
                "kind": "alert-note",
                "title": card["title"],
                "text": card["note"],
                "source": "",
                "page": "",
                "chars": len(card["note"]),
            })
        for i, sec in enumerate(card["sections"], 1):
            items.append({
                "id": f"{card['id']}#{i}",
                "kind": "alert-section",
                "title": f"{card['title']}／{sec['heading']}",
                "text": sec["quote"],
                "source": sec.get("source", ""),
                "page": sec.get("page", ""),
                "chars": len(sec["quote"]),
            })
    for guide in bundle["GUIDES"]:
        for i, sec in enumerate(guide["sections"], 1):
            items.append({
                "id": f"guide-{guide['id']}#{i}",
                "kind": "guide-section",
                "title": f"{guide['title']}／{sec['heading']}",
                "text": sec["quote"],
                "source": sec.get("source", ""),
                "page": sec.get("page", ""),
                "chars": len(sec["quote"]),
            })
            if sec.get("note"):
                items.append({
                    "id": f"guide-{guide['id']}#{i}#note",
                    "kind": "guide-note",
                    "title": guide["title"],
                    "text": sec["note"],
                    "source": "",
                    "page": "",
                    "chars": len(sec["note"]),
                })
    for item in bundle["KIT_ITEMS"]:
        items.append({
            "id": f"kit-{item['id']}",
            "kind": "kit-item",
            "title": item["label"],
            "text": item["label"],
            "source": item.get("source", ""),
            "page": item.get("page", ""),
            "chars": len(item["label"]),
        })
    ui = [
        ("ui-banner", "本服務供防災準備參考，不能取代官方警報與指示。遇緊急狀況請依警報聲、國家級警報與現場引導行動。"),
        ("ui-download", "現在沒有網路，這支手機也還沒有縣市離線包。指引和避難包清單仍可使用。附近地點要等恢復連線，或先下載離線包。"),
        ("ui-home", "別慌，先看最近的避難處"),
        ("ui-guide-intro", "步驟照官方原文，頁碼寫在各段後面。"),
        ("ui-place-source", "來源：機關"),
        ("ui-place-geocode", "沒有可標示的官方座標，只供搜尋。"),
        ("ui-easy", "簡易首頁"),
        ("ui-offline", "線上模式，尚未離線"),
    ]
    for item_id, text in ui:
        items.append({
            "id": item_id,
            "kind": "ui",
            "title": item_id,
            "text": text,
            "source": "",
            "page": "",
            "chars": len(text),
        })
    fields = [
        ("field-name", "地點名稱"),
        ("field-address", "地址"),
        ("field-distance", "距離與方向"),
        ("field-capacity", "容量"),
        ("field-phone", "電話"),
        ("field-hazards", "適用災害"),
        ("field-grade", "緊急醫療能力"),
        ("field-floor", "樓層"),
        ("field-geocode-note", "門牌比對長註"),
        ("field-coord-note", "座標改正說明"),
        ("field-source-footer", "每筆來源頁尾"),
        ("field-hours", "營業或簡介欄"),
    ]
    for item_id, text in fields:
        items.append({
            "id": item_id,
            "kind": "place-field",
            "title": text,
            "text": text,
            "source": "",
            "page": "",
            "chars": len(text),
        })
    return items


# Each question lists content ids that can answer it, and an optional map layer.
QUESTIONS = {
    "airraid": [
        ("air-walk", "最近的防空避難能否在約 5 分鐘內走到？", "airraid", ["card-airraid#2", "card-airraid#3", "guide-airraid#1", "field-distance", "field-name", "field-address", "field-floor"]),
        ("air-action", "警報響了，室內或路上現在要做什麼？", None, ["card-airraid#1", "card-airraid#2", "card-airraid#3", "card-airraid#4", "card-airraid#5", "guide-airraid#1", "guide-airraid#2", "guide-airraid#3", "guide-airraid#4"]),
        ("air-sound", "這是空襲警報還是解除警報？", None, ["alert-signals#2", "alert-signals#3", "alert-signals#5", "guide-alerts#1", "guide-alerts#2"]),
    ],
    "outage": [
        ("outage-do", "停電時先做哪幾件事？", None, ["card-outage#1", "card-outage#2", "card-outage#3", "card-outage#4", "card-outage#5", "guide-outage#2"]),
        ("outage-water", "停水時最近哪裡可以取水？", "water", ["guide-outage#1", "field-name", "field-address", "field-distance"]),
        ("outage-shelter", "若要離開住家，最近的避難收容處所在哪？", "shelters", ["card-outage", "field-name", "field-distance", "field-address"]),
    ],
    "comms": [
        ("comms-112", "手機沒訊號時還能怎麼求救？", None, ["card-comms#1", "guide-comms#1", "guide-phones#1"]),
        ("comms-radio", "要聽哪個廣播頻率？", None, ["card-comms#4", "guide-comms#2", "guide-comms#3"]),
        ("comms-police", "廣播也沒有時，最近的警察單位在哪？", "police", ["card-comms#3", "guide-info#3", "field-name", "field-distance"]),
    ],
    "quake": [
        ("quake-do", "地震當下要趴下、掩護、穩住嗎？", None, ["card-quake#1", "card-quake#2", "card-quake#3"]),
        ("quake-shelter", "房子不能住時，最近的避難收容處所在哪？", "shelters", ["card-quake#4", "field-name", "field-distance", "field-capacity"]),
        ("quake-hospital", "有人受傷時，最近的急救責任醫院在哪？", "hospitals", ["guide-firstaid#1", "field-name", "field-grade", "field-distance"]),
    ],
    "typhoon": [
        ("typhoon-do", "颱風或淹水時要不要外出、要不要往高處？", None, ["card-typhoon#1", "card-typhoon#2", "card-typhoon#3", "card-typhoon#4"]),
        ("typhoon-shelter", "最近的避難收容處所在哪？", "shelters", ["field-name", "field-distance", "field-hazards"]),
        ("typhoon-flood", "這裡的淹水潛勢圖能不能當疏散依據？", None, ["card-typhoon#5", "guide-compound#2"]),
    ],
    "supply": [
        ("supply-pack", "物資短缺時要準備什麼、避難包有哪些？", None, ["card-supply#2", "kit-food", "kit-home-food", "guide-kit#1", "guide-kit#2"]),
        ("supply-point", "最近的官方配售站在哪？", "supply", ["card-supply#4", "guide-ration#3", "field-name", "field-address"]),
        ("supply-rule", "配售要帶什麼、買哪些品項？", None, ["card-supply#3", "card-supply#4", "guide-ration#2", "guide-ration#3"]),
    ],
    "rumor": [
        ("rumor-check", "這則投降或災情訊息要怎麼查證？", None, ["card-rumor#1", "card-rumor#2", "card-rumor#3", "guide-info#1", "guide-info#2"]),
        ("rumor-source", "官方澄清或正確消息要去哪裡看？", None, ["card-rumor#4", "guide-info#3"]),
    ],
    "nuclear": [
        ("nuke-where", "核子事故時最近的集結點或收容處所在哪？", "nuclear", ["field-name", "field-distance", "field-address"]),
        ("nuke-action", "核子事故時官方要民眾做什麼？", None, ["card-nuclear#1", "card-nuclear#2", "card-nuclear#3", "card-nuclear#4"]),
    ],
    "island": [
        ("island-shelter", "離島上最近的避難收容或防空處所在哪？", "shelters", ["field-name", "field-distance"]),
        ("island-hospital", "離島上最近能上圖的急救責任醫院在哪？", "hospitals", ["field-name", "field-distance"]),
        ("island-supply", "離島物資中斷時，本庫有沒有當地配售站？", "supply", ["card-supply#note", "guide-ration#3"]),
    ],
}


def assign_scenarios(rng, persona):
    weights = {
        "airraid": 22,
        "outage": 16,
        "comms": 12,
        "quake": 16,
        "typhoon": 14,
        "supply": 8,
        "rumor": 7,
    }
    if persona["county"] in NUCLEAR_COUNTIES:
        weights["nuclear"] = 4
    if persona["county"] in ISLANDS or persona["town"] in {"琉球鄉", "蘭嶼鄉", "綠島鄉"}:
        weights["island"] = 8
    count = int(rng.choice([1, 2, 3], p=[0.45, 0.40, 0.15]))
    names = list(weights)
    picked = []
    for _ in range(count):
        remain = [n for n in names if n not in picked]
        if not remain:
            break
        picked.append(weighted_choice(rng, remain, [weights[n] for n in remain]))
    return picked


FIRST_PACK_LAYERS = {"airraid", "shelters", "aed"}


def score_map_question(qid, layer, persona, dist):
    if not persona["downloaded"]:
        return "none", "尚未下載離線資料，地圖題無法作答", []
    if persona.get("pack") == "first" and layer not in FIRST_PACK_LAYERS:
        return "none", "只有首次包，這個圖層要等全國核心資料下載完", []
    meters = dist.get(layer)
    if meters is None:
        return "none", "這個位置找不到可上圖的官方點位", []
    slow = persona["age"] == "65+" or persona["mobility"]
    minutes = walk_minutes(meters, slow)
    fields = ["field-name", "field-address", "field-distance"]
    if layer == "airraid":
        fields.append("field-floor")
    if qid in {"air-walk"}:
        if minutes <= 5:
            return "full", f"最近點直線 {meters:.0f} 公尺，估計步行 {minutes:.1f} 分鐘", fields
        if meters <= 1000:
            return "partial", f"找得到點位，但估計步行 {minutes:.1f} 分鐘，超過 5 分鐘", fields
        return "partial", f"找得到點位，但直線已有 {meters:.0f} 公尺", fields
    if qid == "outage-water":
        if persona.get("water_open"):
            if meters <= 1000:
                return "full", f"最近且未標未開設的供水點直線 {meters:.0f} 公尺", fields
            return "partial", f"有供水點，但直線 {meters:.0f} 公尺", fields
        if persona.get("water_any") is not None:
            return "partial", "找得到供水站，但清冊標示未開設或沒有座標，不能當成已開放", fields
        return "none", "這個縣市沒有可上圖的官方供水站", []
    if qid in {"supply-point", "island-supply"}:
        if meters <= 3000:
            return "full", f"最近可上圖配售站直線 {meters:.0f} 公尺", fields
        return "partial", f"找得到配售站，但直線 {meters:.0f} 公尺", fields
    if qid in {"quake-hospital", "island-hospital"}:
        fields = fields + ["field-grade", "field-phone"]
        if meters <= 5000:
            return "full", f"最近可上圖醫院直線 {meters:.0f} 公尺", fields
        return "partial", f"找得到醫院，但直線 {meters:.0f} 公尺；另有醫院沒有官方座標", fields
    if qid == "nuke-where":
        if meters <= 5000:
            return "full", f"最近核安點位直線 {meters:.0f} 公尺", fields
        return "partial", f"找得到核安點位，但直線 {meters:.0f} 公尺", fields
    # shelters, police, island shelter
    limit = 3000 if layer != "airraid" else 1000
    if meters <= limit:
        return "full", f"最近點直線 {meters:.0f} 公尺", fields
    return "partial", f"找得到點位，但直線 {meters:.0f} 公尺", fields


def score_text_question(qid, persona, items_by_id):
    # Text answers live in the app shell, so they do not require the data download.
    mapping = {
        "air-action": "full",
        "air-sound": "full",
        "outage-do": "full",
        "comms-112": "full",
        "comms-radio": "full",
        "quake-do": "full",
        "typhoon-do": "full",
        "typhoon-flood": "partial",
        "supply-pack": "full",
        "supply-rule": "full",
        "rumor-check": "full",
        "rumor-source": "full",
        "nuke-action": "full" if "card-nuclear#1" in items_by_id else "none",
    }
    status = mapping.get(qid, "partial")
    reason = {
        "full": "指引或速查卡有對應的官方步驟",
        "partial": "只有圖層限制說明，沒有告訴這個人家裡會不會淹",
        "none": "核心指引沒有對應步驟",
    }[status]
    if persona["language"] == "limited" and status == "full":
        status = "partial"
        reason = "有官方原文，但句子偏長，閱讀吃力的人只能算部分可用"
    if persona["age"] == "0-14" and status == "full" and qid in {"air-sound", "rumor-check", "supply-rule"}:
        status = "partial"
        reason = "內容在，但預設不是給兒童的短句"
    return status, reason


def classify_item(item, served, critical):
    # Critical safety text stays 有效 even when this question set did not ask for it.
    if item["id"] in critical or item["kind"] == "kit-item" or served >= 20:
        return "有效"
    if served > 0:
        return "低效"
    return "無效/冗餘"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", default="before")
    args = parser.parse_args()
    label = args.label
    OUT.mkdir(parents=True, exist_ok=True)

    rng = np.random.default_rng(SEED)
    _, by_county, county_pop = load_population()
    villages = load_villages()
    total_pop = sum(county_pop.values())
    shares = {c: county_pop[c] / total_pop for c in COUNTIES}
    allocation = largest_remainder(shares, N)

    layers = {
        "shelters": load_points(DATA / "shelters.json"),
        "airraid": load_points(DATA / "airraid.json"),
        "aed": load_points(DATA / "aed.json"),
        "hospitals": load_points(DATA / "hospitals.json"),
        "water": load_points(DATA / "water.json"),
        "water_open": load_points(DATA / "water.json", usable=lambda r: "未開設" not in (r.get("g") or "")),
        "supply": load_points(DATA / "supply.json"),
        "police": load_points(DATA / "police.json"),
        "nuclear_assembly": load_points(DATA / "nuclear-assembly.json"),
        "nuclear_shelter": load_points(DATA / "nuclear-shelter.json"),
    }

    personas = []
    unmatched_home = 0
    for county in COUNTIES:
        pool = by_county[county]
        weights = [row["people"] for row in pool]
        for _ in range(allocation[county]):
            village = weighted_choice(rng, pool, weights)
            geom = villages.get(village["villcode"])
            if geom:
                lon, lat = sample_point(rng, geom["geom"])
            else:
                unmatched_home += 1
                lon, lat = None, None
            age_weights = [village["age_0_14"], village["age_15_39"], village["age_40_64"], village["age_65_plus"]]
            age = weighted_choice(rng, ["0-14", "15-39", "40-64", "65+"], age_weights)
            mobility = bool(rng.random() < (0.38 if age == "65+" else 0.05))
            phone = choice_p(rng, PHONE_P)
            language = choice_p(rng, LANG_P)
            download_p = 0.42
            if age == "65+":
                download_p -= 0.16
            if phone == "lowend":
                download_p -= 0.12
            if age == "0-14":
                download_p -= 0.08
            if label == "tiers":
                # First open now starts the county pack. Every persona in this
                # run is modelled as having at least that pack. Full-core
                # completion is a stated assumption, not a measured rate:
                # gzip core is 4,745,376 bytes and the download starts by itself
                # and can resume, so the base completion share is 0.74.
                downloaded = True
                core_p = 0.74
                if age == "65+":
                    core_p -= 0.08
                if phone == "lowend":
                    core_p -= 0.06
                if age == "0-14":
                    core_p -= 0.04
                core_done = bool(rng.random() < max(0.55, core_p))
            else:
                downloaded = bool(rng.random() < max(0.12, download_p))
                core_done = downloaded
            setting = urban_rural(village["town"])
            if setting == "urban":
                housing = weighted_choice(rng, ["highrise", "apartment", "house"], [0.34, 0.51, 0.15])
            else:
                housing = weighted_choice(rng, ["highrise", "apartment", "house"], [0.06, 0.24, 0.70])
            persona = {
                "id": f"P{len(personas)+1:04d}",
                "county": county,
                "town": village["town"],
                "village": village["village"],
                "villcode": village["villcode"],
                "lon": lon,
                "lat": lat,
                "age": age,
                "mobility": mobility,
                "phone": phone,
                "downloaded": downloaded,
                "core": core_done,
                "pack": "core" if core_done else ("first" if downloaded else "none"),
                "language": language,
                "kids": bool(rng.random() < 0.28),
                "pets": bool(rng.random() < 0.22),
                "housing": housing,
                "setting": setting,
            }
            persona["scenarios"] = assign_scenarios(rng, persona)
            personas.append(persona)

    # Distances
    for persona in personas:
        dist = {}
        if persona["lon"] is None:
            persona["distance_m"] = dist
            persona["distance_first"] = {}
            continue
        lon, lat = persona["lon"], persona["lat"]
        for key in ("shelters", "airraid", "aed", "hospitals", "supply", "police"):
            _, meters = nearest(lon, lat, layers[key][1], layers[key][2])
            dist[key] = meters
        _, water_any = nearest(lon, lat, layers["water"][1], layers["water"][2])
        _, water_open = nearest(lon, lat, layers["water_open"][1], layers["water_open"][2])
        persona["water_any"] = water_any
        persona["water_open"] = water_open is not None
        dist["water"] = water_open if water_open is not None else water_any
        _, n1 = nearest(lon, lat, layers["nuclear_assembly"][1], layers["nuclear_assembly"][2])
        _, n2 = nearest(lon, lat, layers["nuclear_shelter"][1], layers["nuclear_shelter"][2])
        dist["nuclear"] = min([m for m in (n1, n2) if m is not None], default=None)
        persona["distance_m"] = dist
        first = {}
        for key in ("shelters", "airraid", "aed"):
            kept, lons, lats = layers[key]
            idx = [i for i, rec in enumerate(kept) if rec.get("c") == persona["county"]]
            if not idx:
                first[key] = None
            else:
                _, meters = nearest(lon, lat, lons[idx], lats[idx])
                first[key] = meters
        persona["distance_first"] = first

    content = dump_content()
    items = content_items(content)
    items_by_id = {item["id"]: item for item in items}
    served = Counter()
    question_rows = []
    status_counts = Counter()

    for persona in personas:
        for scenario in persona["scenarios"]:
            for qid, prompt, layer, content_ids in QUESTIONS[scenario]:
                if layer:
                    distances = persona["distance_m"]
                    if label == "tiers" and not persona["core"]:
                        distances = persona["distance_first"]
                    status, reason, fields = score_map_question(qid, layer, persona, distances)
                    # The before card did not show floor. Count that field only after the card shows it.
                    if label == "before":
                        fields = [field for field in fields if field != "field-floor"]
                        content_ids = [item_id for item_id in content_ids if item_id != "field-floor"]
                    used = list(content_ids) + fields
                else:
                    status, reason = score_text_question(qid, persona, items_by_id)
                    used = list(content_ids)
                if status != "none":
                    for item_id in used:
                        if item_id in items_by_id:
                            served[item_id] += 1
                    if persona["downloaded"] or not layer:
                        served["ui-banner"] += 1
                    if not persona["downloaded"] and layer:
                        served["ui-download"] += 1
                    if persona["age"] == "65+" or persona["mobility"]:
                        served["ui-easy"] += 1
                status_counts[status] += 1
                question_rows.append({
                    "persona": persona["id"],
                    "county": persona["county"],
                    "setting": persona["setting"],
                    "age": persona["age"],
                    "downloaded": persona["downloaded"],
                    "scenario": scenario,
                    "question": qid,
                    "prompt": prompt,
                    "status": status,
                    "reason": reason,
                })

    # Coverage
    coverage_rows = []
    bands = (300, 500, 1000, 3000)
    for county in COUNTIES + ["全部"]:
        for setting in ("urban", "rural", "全部"):
            group = [
                p for p in personas
                if p["lon"] is not None
                and (county == "全部" or p["county"] == county)
                and (setting == "全部" or p["setting"] == setting)
            ]
            if not group:
                continue
            row = {"county": county, "setting": setting, "n": len(group)}
            for layer in ("airraid", "shelters", "aed", "hospitals", "water", "supply"):
                for band in bands:
                    hit = sum(1 for p in group if p["distance_m"].get(layer) is not None and p["distance_m"][layer] <= band)
                    row[f"{layer}_{band}"] = round(hit / len(group), 4)
            coverage_rows.append(row)

    critical = {
        "ui-banner", "ui-download", "ui-home", "ui-easy", "ui-offline",
        "card-airraid#1", "card-airraid#2", "card-airraid#3", "card-airraid#4",
        "alert-signals#2", "alert-signals#3", "alert-signals#5",
        "guide-phones#1", "guide-firstaid#2", "guide-firstaid#3", "guide-firstaid#4", "guide-firstaid#5",
        "guide-alerts#3", "card-quake#1", "card-quake#3", "card-outage#1",
        "field-name", "field-address", "field-distance", "field-phone",
    }
    audit = []
    for item in items:
        count = served[item["id"]]
        audit.append({
            **item,
            "served": count,
            "class": classify_item(item, count, critical),
        })

    # Duplicate sentences
    text_groups = defaultdict(list)
    for item in items:
        key = item["text"].strip()
        if len(key) >= 12:
            text_groups[key].append(item["id"])
    duplicates = [
        {"text": text, "ids": ids, "chars": len(text)}
        for text, ids in text_groups.items()
        if len(ids) > 1
    ]
    duplicates.sort(key=lambda row: (-len(row["ids"]), -row["chars"]))

    long_items = sorted(
        [item for item in audit if item["kind"] in {"quick-step", "guide-section", "alert-section", "alert-note", "quick-note", "guide-note"}],
        key=lambda row: -row["chars"],
    )[:15]

    # Data usability
    data_notes = {}
    for name in ("shelters", "airraid", "aed", "hospitals", "water", "supply", "police", "fire"):
        payload = json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))
        records = payload["records"]
        no_xy = sum(1 for r in records if r.get("x") is None or r.get("y") is None)
        data_notes[name] = {
            "records": len(records),
            "noCoords": no_xy,
            "bytes": (DATA / f"{name}.json").stat().st_size,
        }
    water_recs = json.loads((DATA / "water.json").read_text(encoding="utf-8"))["records"]
    data_notes["water"]["markedClosed"] = sum(1 for r in water_recs if "未開設" in (r.get("g") or ""))
    quarantine_bytes = 0
    quarantine_records = 0
    for path in DATA.glob("*-quarantine.json"):
        quarantine_bytes += path.stat().st_size
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict) and isinstance(payload.get("records"), list):
            quarantine_records += len(payload["records"])
        elif isinstance(payload, list):
            quarantine_records += len(payload)

    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    file_bytes = {entry["path"]: entry["bytes"] for entry in manifest.get("files", [])}

    class_chars = Counter()
    class_items = Counter()
    for item in audit:
        class_chars[item["class"]] += item["chars"]
        class_items[item["class"]] += 1

    # Record-level effective share: a mapped record is effective if it is the nearest
    # point of its layer for at least one downloaded persona within 3 km.
    nearest_ids = defaultdict(set)
    for persona in personas:
        if not persona["downloaded"] or persona["lon"] is None:
            continue
        for layer in ("shelters", "airraid", "aed", "hospitals", "supply", "police"):
            recs, lons, lats = layers[layer]
            idx, meters = nearest(persona["lon"], persona["lat"], lons, lats)
            if idx is not None and meters <= 3000:
                nearest_ids[layer].add(recs[idx]["id"])
    record_effective = {}
    for layer in ("shelters", "airraid", "aed", "hospitals", "supply", "police"):
        recs = json.loads((DATA / f"{layer}.json").read_text(encoding="utf-8"))["records"]
        usable = [r for r in recs if r.get("x") is not None]
        hit = len(nearest_ids[layer])
        record_effective[layer] = {
            "records": len(recs),
            "mapped": len(usable),
            "nearestWithin3km": hit,
            "shareNearest": round(hit / len(recs), 4) if recs else 0,
        }

    answered = status_counts["full"] + status_counts["partial"] + status_counts["none"]
    downloaded_rows = [q for q in question_rows if q["downloaded"]]
    not_rows = [q for q in question_rows if not q["downloaded"]]

    def share_block(rows):
        n = len(rows) or 1
        return {
            "questions": len(rows),
            "fullShare": round(sum(q["status"] == "full" for q in rows) / n, 4),
            "partialShare": round(sum(q["status"] == "partial" for q in rows) / n, 4),
            "noneShare": round(sum(q["status"] == "none" for q in rows) / n, 4),
        }
    summary = {
        "label": label,
        "simulation": True,
        "seed": SEED,
        "personas": len(personas),
        "questions": answered,
        "full": status_counts["full"],
        "partial": status_counts["partial"],
        "none": status_counts["none"],
        "fullShare": round(status_counts["full"] / answered, 4),
        "partialShare": round(status_counts["partial"] / answered, 4),
        "noneShare": round(status_counts["none"] / answered, 4),
        "downloadedOnly": share_block(downloaded_rows),
        "notDownloadedOnly": share_block(not_rows),
        "downloadedShare": round(sum(p["downloaded"] for p in personas) / len(personas), 4),
        "firstPackShare": round(sum(p["downloaded"] for p in personas) / len(personas), 4),
        "coreShare": round(sum(p.get("core") for p in personas) / len(personas), 4),
        "tierAssumption": None if label != "tiers" else {
            "firstPack": "每位模擬居民都至少有首次包。這是依新的首次開啟流程做的模型，不是實測下載率。",
            "coreBase": 0.74,
            "coreAdjustments": "65 歲以上減 8 個百分點，低階機減 6 個百分點，0–14 歲減 4 個百分點，最低 55%。",
            "coreBytes": 4745376,
            "why": "全國核心改為 gzip 壓縮包，約 4.75 MB，而且首次包完成後會自動接著下載，中斷後可續傳。完成比例是依這個體積與流程寫下的假設。",
            "firstPackDistance": "只有首次包時，防空、避難收容、AED 只用本縣市點位。雲林縣與金門縣的本縣防空點是空的。其他地圖圖層要等全國核心。",
        },
        "elderlyShare": round(sum(p["age"] == "65+" for p in personas) / len(personas), 4),
        "unmatchedHome": unmatched_home,
        "allocation": allocation,
        "populationTotal": total_pop,
        "populationMonth": "11511",
        "contentChars": dict(class_chars),
        "contentItems": dict(class_items),
        "recordEffective": record_effective,
        "dataNotes": data_notes,
        "quarantineRecords": quarantine_records,
        "quarantineBytes": quarantine_bytes,
        "bundleBytes": manifest.get("totalDataBytes"),
        "fileBytes": file_bytes,
        "duplicateGroups": len(duplicates),
        "walkAssumption": {
            "detour": DETOUR,
            "adultMetersPerMinute": WALK_ADULT_M_PER_MIN,
            "slowMetersPerMinute": WALK_SLOW_M_PER_MIN,
            "note": "步行時間 = 直線距離 × 1.3 ÷ 步速。這不是路網時間。",
        },
    }

    # County answer table
    county_rows = []
    for county in COUNTIES:
        rows = [q for q in question_rows if q["county"] == county]
        if not rows:
            continue
        county_rows.append({
            "county": county,
            "personas": allocation[county],
            "questions": len(rows),
            "full": sum(q["status"] == "full" for q in rows),
            "partial": sum(q["status"] == "partial" for q in rows),
            "none": sum(q["status"] == "none" for q in rows),
            "fullShare": round(sum(q["status"] == "full" for q in rows) / len(rows), 4),
            "airraid1km": next(r["airraid_1000"] for r in coverage_rows if r["county"] == county and r["setting"] == "全部"),
            "shelter1km": next(r["shelters_1000"] for r in coverage_rows if r["county"] == county and r["setting"] == "全部"),
        })

    prefix = OUT / label
    prefix.mkdir(parents=True, exist_ok=True)
    (prefix / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    (prefix / "audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
    (prefix / "duplicates.json").write_text(json.dumps(duplicates[:40], ensure_ascii=False, indent=2), encoding="utf-8")
    (prefix / "long-items.json").write_text(json.dumps(long_items, ensure_ascii=False, indent=2), encoding="utf-8")

    with (prefix / "personas.csv").open("w", encoding="utf-8", newline="") as f:
        fields = ["id", "county", "town", "village", "villcode", "lon", "lat", "age", "mobility", "phone", "downloaded", "core", "pack", "language", "kids", "pets", "housing", "setting", "scenarios"]
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for persona in personas:
            row = {k: persona[k] for k in fields if k != "scenarios"}
            row["scenarios"] = "|".join(persona["scenarios"])
            writer.writerow(row)
    with (prefix / "questions.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(question_rows[0]))
        writer.writeheader()
        writer.writerows(question_rows)
    with (prefix / "coverage.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(coverage_rows[0]))
        writer.writeheader()
        writer.writerows(coverage_rows)
    with (prefix / "counties.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(county_rows[0]))
        writer.writeheader()
        writer.writerows(county_rows)
    with (prefix / "audit.csv").open("w", encoding="utf-8", newline="") as f:
        fields = ["id", "kind", "title", "chars", "served", "class", "source", "page"]
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for item in audit:
            writer.writerow({k: item[k] for k in fields})

    online = score_online_models(personas, items_by_id)
    (prefix / "online-summary.json").write_text(json.dumps(online, ensure_ascii=False, indent=2), encoding="utf-8")

    print(json.dumps({
        "label": label,
        "questions": answered,
        "full": summary["fullShare"],
        "partial": summary["partialShare"],
        "none": summary["noneShare"],
        "downloaded": summary["downloadedShare"],
        "contentItems": summary["contentItems"],
        "duplicates": len(duplicates),
        "onlineWithPack": online["withCountyPack"],
        "onlineWithoutPack": online["withoutCountyPack"],
    }, ensure_ascii=False))


# Realistic connectivity is a separate model. It does not change the old scores.
ONLINE_BASE = {
    "comms": 0.0,
    "airraid": 0.35,
    "quake": 0.62,
    "outage": 0.70,
    "typhoon": 0.78,
    "nuclear": 0.72,
    "island": 0.64,
    "supply": 0.84,
    "rumor": 0.88,
}


def online_share(persona, scenario):
    if scenario == "comms":
        return 0.0
    share = ONLINE_BASE[scenario]
    if persona["age"] == "65+":
        share -= 0.08
    if persona["phone"] == "lowend":
        share -= 0.06
    if persona["setting"] == "rural":
        share -= 0.05
    return min(0.95, max(0.05, share))


def score_online_models(personas, items_by_id):
    rng = np.random.default_rng(SEED + 17)
    draws = []
    for persona in personas:
        for scenario in persona["scenarios"]:
            draws.append((persona, scenario, bool(rng.random() < online_share(persona, scenario))))

    def run(pack):
        counts = Counter()
        map_none = 0
        online_questions = 0
        offline_questions = 0
        for persona, scenario, online in draws:
            for qid, prompt, layer, content_ids in QUESTIONS[scenario]:
                if layer:
                    if online or pack:
                        open_persona = dict(persona)
                        open_persona["downloaded"] = True
                        open_persona["pack"] = "core"
                        status, reason, _fields = score_map_question(qid, layer, open_persona, persona["distance_m"])
                    else:
                        status, reason = "none", "提問當下離線，而且沒有縣市包，地圖題無法作答"
                    if status == "none":
                        map_none += 1
                else:
                    status, reason = score_text_question(qid, persona, items_by_id)
                counts[status] += 1
                if online:
                    online_questions += 1
                else:
                    offline_questions += 1
        total = sum(counts.values()) or 1
        return {
            "questions": total,
            "full": counts["full"],
            "partial": counts["partial"],
            "none": counts["none"],
            "fullShare": round(counts["full"] / total, 4),
            "partialShare": round(counts["partial"] / total, 4),
            "noneShare": round(counts["none"] / total, 4),
            "mapNone": map_none,
            "onlineQuestions": online_questions,
            "offlineQuestions": offline_questions,
        }

    online_person_scenarios = sum(1 for _p, _s, online in draws if online)
    return {
        "model": "online-realistic",
        "seed": SEED + 17,
        "assumptions": {
            "oldModel": "舊模型維持不變：沒有下載離線資料時，地圖題一律無法回答。這是離線限定假設，不是這次新模型。",
            "onlineFirst": "新模型假設：提問當下若手機連得上網，地圖資料可以即時取得，不必先下載縣市包。",
            "comms": "通訊中斷情境視為電信中斷，連線比例 0。",
            "airraid": "空襲情境不假設全面斷訊，但網路壅塞，基準連線比例 0.35。",
            "other": "地震 0.62、停電 0.70、颱風 0.78、核子事故 0.72、離島 0.64、物資 0.84、假訊息 0.88。",
            "adjustments": "65 歲以上減 8 個百分點，低階手機減 6 個百分點，鄉村減 5 個百分點。通訊中斷以外，最低 0.05、最高 0.95。",
            "pack": "有縣市包時，離線仍可用已下載的全國點位作答。沒有縣市包且離線時，地圖題無法回答。文字題兩種情況都沿用舊評分。",
            "notMeasured": "這些連線比例是寫明的假設，不是電信業者或使用者的實測。",
        },
        "scenarioOnlineBase": ONLINE_BASE,
        "personaScenarios": len(draws),
        "onlinePersonaScenarios": online_person_scenarios,
        "withCountyPack": run(True),
        "withoutCountyPack": run(False),
    }


if __name__ == "__main__":
    main()
