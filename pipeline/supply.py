#!/usr/bin/env python3
"""Add official supply, emergency-water, and CPC gas-station records.

Coordinates are copied only from the official file. Address-only lists stay
searchable and are not geocoded. Points outside Taiwan, outside the listed
county, or sharing one published coordinate across three or more different
addresses are kept for search and left off the map.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen

from shapely.geometry import Point, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw" / "supply"
OUT = ROOT / "app" / "public" / "data"
ASSETS = ROOT / "app" / "public" / "__cursor" / "assets" / "data"
TAIPEI = timezone(timedelta(hours=8))
LICENSE = "政府資料開放授權條款－第1版"
HANDBOOK_LICENSE = "待查證（官方公開 PDF，本庫僅摘錄表列欄位，不改寫座標）"
UA = "Mozilla/5.0 (compatible; offline-prep-pipeline/1.0; +https://data.gov.tw/)"

COUNTIES = [
    "臺北市", "新北市", "桃園市", "臺中市", "臺南市", "高雄市", "基隆市", "新竹市", "新竹縣",
    "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣",
    "臺東縣", "澎湖縣", "金門縣", "連江縣",
]

SUPPLY_SOURCES = [
    {
        "id": "supply-taipei",
        "county": "臺北市",
        "agency": "臺北市政府",
        "title": "臺北市政府民生必需品配售站一覽表",
        "url": "https://www-ws.gov.taipei/Download.ashx?icon=..pdf&n=KOmZhOmMhOS6jCnoh7rljJfluILphY3llK7nq5kucGRm&u=LzAwMS9VcGxvYWQvNTIyL3JlbGZpbGUvMjU1MzkvOTQyNjMyNi9kM2UzZDJmNS00MGJmLTQ3NTAtOTQ4ZS1lMDY4ZWFhMjBlOTYucGRm",
        "file": "taipei-dist.pdf",
        "kind": "pdf-coords",
        "note": "清冊日期標示 114.02.21，共 364 處。",
    },
    {
        "id": "supply-taoyuan",
        "county": "桃園市",
        "agency": "桃園市政府經濟發展局",
        "title": "桃園市政府民生必需品配售站一覽表",
        "url": "https://ws.tycg.gov.tw/Download.ashx?u=LzAwMS9VcGxvYWQvOTQvcmVsZmlsZS8xMjE3MS8xNDAxNTIwL2JjZDQ0YTg5LTAwNjUtNDcwMC1iNzMwLTZiOWUzMzZmYmU1NS5wZGY%3d&n=5qGD5ZyS5biC5pS%2f5bqc5rCR55Sf5b%2bF6ZyA5ZOB6YWN5ZSu56uZ5LiA6Ka96KGoLnBkZg%3d%3d",
        "file": "taoyuan-dist.pdf",
        "kind": "pdf-coords",
        "page": "https://cab.tycg.gov.tw/News_Content.aspx?n=7859&s=1401520&sms=12171",
        "note": "民政局頁面上版日期 114-07-04。表頭緯度欄在經度欄之前。",
    },
    {
        "id": "supply-tainan",
        "county": "臺南市",
        "agency": "臺南市政府經濟發展局",
        "title": "臺南市轄區民生必需品配售站一覽表",
        "url": "https://w3fs.tainan.gov.tw/Download.ashx?n=5rCR55Sf5b%2BF6ZyA5ZOB6YWN5ZSu56uZ6LOH6KiKLTExMTEyMjbmlLkucGRm&u=LzAwMS9VcGxvYWQvMjIvcmVsZmlsZS85NzQ5Lzc4OTMzMDcvODMxZTU3MDctOGMwMi00ODUzLTk0ZDUtZWQ2YWZiN2Q2NmUyLnBkZg%3D%3D",
        "file": "tainan-dist.pdf",
        "kind": "pdf-coords",
        "note": "檔名標示 1111226。部分座標以逗號代替小數點，只還原原文數字，不另補點。",
    },
    {
        "id": "supply-changhua",
        "county": "彰化縣",
        "agency": "彰化縣政府經濟暨綠能發展處",
        "title": "彰化縣政府民生必需品配售站一覽表",
        "url": "https://ctrl.chcg.gov.tw/files/47_20230310132824347_%E5%BD%B0%E5%8C%96%E7%B8%A326%E9%84%89%E9%8E%AE%E5%B8%82-%E6%B0%91%E7%94%9F%E5%BF%85%E9%9C%80%E5%93%81%E9%85%8D%E5%94%AE%E7%AB%99%E4%B8%80%E8%A6%BD%E8%A1%A8_2025.pdf",
        "file": "changhua-dist.pdf",
        "kind": "pdf-coords",
        "note": "檔名標示 2025。",
    },
    {
        "id": "supply-keelung",
        "county": "基隆市",
        "agency": "基隆市政府",
        "title": "基隆市全民國防應變手冊（113年修訂）配售站表",
        "url": "https://www.klcg.gov.tw/wSite/public/Attachment/00808/f1731977287499.pdf",
        "file": "keelung-handbook.pdf",
        "kind": "keelung",
        "note": "只摘錄手冊中的基隆市配售站表。",
    },
    {
        "id": "supply-chiayi-city",
        "county": "嘉義市",
        "agency": "嘉義市政府建設處",
        "title": "嘉義市民生必需品配售站名冊",
        "url": "https://icmp-ws.chiayi.gov.tw/Download.ashx?u=LzAwMS9VcGxvYWQvNDAwL3JlbGZpbGUvODk5OC8zNjI2LzcwMzMyN2I5LTI2MzAtNDkzNi04MTE5LTU2Y2MwYzBjMzhkNy5wZGY%3d&n=57ay56uZ5YWs5biD54mILTExNOW5tOWYiee%2bqeW4gumFjeWUruermeips%2be0sOizh%2baWmTIwMjUwNjAx5pu05pawLnBkZg%3d%3d",
        "file": "chiayi-dist.pdf",
        "kind": "pdf-address",
        "page": "https://economic.chiayi.gov.tw/cp.aspx?n=9667",
        "note": "名冊標示 114 年並於 20250601 更新。官方檔未列座標。",
    },
]

WATER_KML = [
    ("water-taipei-eng", "臺北地區災時緊急供水站狀態資訊", "138524", "https://tpwater.blob.core.windows.net/blobfs/EngSupply.kml", "eng.kml", "緊急取水站"),
    ("water-taipei-temp", "臺北地區災時臨時供水站狀態資訊", "138525", "https://tpwater.blob.core.windows.net/blobfs/TempSupply.kml", "temp.kml", "臨時供水站"),
    ("water-taipei-school", "臺北地區災時學校供水站狀態資訊", "128638", "https://tpwater.blob.core.windows.net/blobfs/SchoolSupply.kml", "school.kml", "學校供水站"),
    ("water-taipei-well", "臺北地區災時防災地下水井狀態資訊", "138523", "https://tpwater.blob.core.windows.net/blobfs/Well.kml", "well.kml", "防災水井"),
    ("water-taipei-trading", "臺北地區災時旱災買水站狀態資訊", "138579", "https://tpwater.blob.core.windows.net/blobfs/Trading.kml", "trading.kml", "旱災買水站"),
]

NEW_TAIPEI_DISTRICTS = {
    "板橋區", "三重區", "中和區", "永和區", "新莊區", "新店區", "樹林區", "鶯歌區", "三峽區",
    "淡水區", "汐止區", "瑞芳區", "土城區", "蘆洲區", "五股區", "泰山區", "林口區", "深坑區",
    "石碇區", "坪林區", "三芝區", "石門區", "八里區", "平溪區", "雙溪區", "貢寮區", "金山區",
    "萬里區", "烏來區",
}

TAICHUNG_WATER_URLS = [
    "https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=88c65cc4-c2e5-45bb-bb30-4b4cd717c70b",
    "https://quality.data.gov.tw/dq_download_csv.php?nid=171196&md5_url=8721105f52c24bea907fb2de87caed1d",
]
TAOYUAN_WELL_URLS = [
    "https://opendata.tycg.gov.tw/api/dataset/6aa1dd87-45a1-4e55-9948-a4b94aa48eee/resource/729db883-02bd-4bd6-8017-49790fb76d47/download",
    "https://quality.data.gov.tw/dq_download_csv.php?nid=25939&md5_url=d13b81dff1b1d2842773f03ca0903eac",
]

GAPS = [
    {"county": "新北市", "topic": "配售站", "reason": "新北市全民國防手冊只列少數範例，並請民眾至新北 iMAP 查詢完整站點。本次未找到可下載的全市配售站清冊，未把範例當成全市名冊。"},
    {"county": "新竹市", "topic": "配售站", "reason": "產業發展處公開頁有東區、北區、香山區 PDF，但本次下載回 403，未收錄。"},
    {"county": "新竹縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "苗栗縣", "topic": "配售站", "reason": "縣府公開的民生必需品配售站一覽表 PDF 本次連線失敗，未收錄。"},
    {"county": "南投縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "雲林縣", "topic": "配售站", "reason": "建設處公開的 114 年度配售站 PDF 本次下載回 403，未收錄。"},
    {"county": "嘉義縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "屏東縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "宜蘭縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "花蓮縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "臺東縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "澎湖縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "金門縣", "topic": "配售站", "reason": "找到的是 101 年度計畫，不是現行站點清冊，未收錄。"},
    {"county": "連江縣", "topic": "配售站", "reason": "本次未找到可下載的官方配售站清冊。"},
    {"county": "全國", "topic": "加油站", "reason": "經濟部能源署加油站位置頁本次回 HTTP 500，沒有可下載清冊。已收錄台灣中油官方開放資料，僅含中油體系，不是全部品牌。"},
    {"county": "全國", "topic": "加氣站", "reason": "資料集 6440 是已開業加氣站，不是加油站，未納入加油站圖層。"},
    {"county": "全國其餘縣市", "topic": "緊急供水站", "reason": "除臺北自來水事業處座標清冊、臺南第六區管理處地址清冊、臺中 110 年度臨時供水站地址清冊，以及桃園備用水井取水點地址清冊外，本次未找到其他可下載的官方供水站座標檔。台灣自來水公司開放資料清單沒有緊急供水站點位檔。水利署公有單位抗旱井資料集 129449 只連到圖資下載，這次官方圖資主機沒有回應，未收錄。高雄加水站是日常加水站，不是災時緊急供水站，未收錄。水利署手冊寫明供水站位置與時間以當地自來水事業單位公告為準。"},
    {"county": "桃園市", "topic": "備用水井", "reason": "資料集 25939 有一筆站名為國軍設施。依紅線未收錄該筆，其餘官方取水點只保留站名、行政區與地籍地址，清冊沒有座標。"},
]


def fetch(url: str, dest: Path, timeout: int = 60) -> bytes:
    RAW.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 200 and not looks_blocked(dest.read_bytes()):
        return dest.read_bytes()
    req = Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urlopen(req, timeout=timeout) as res:
        data = res.read()
    if looks_blocked(data) or len(data) < 40:
        raise RuntimeError("官方下載被阻擋或內容過短：" + url)
    dest.write_bytes(data)
    return data


def fetch_first(urls: list[str], dest: Path, timeout: int = 25) -> tuple[bytes, str]:
    errors = []
    for url in urls:
        try:
            return fetch(url, dest, timeout=timeout), url
        except Exception as err:
            errors.append(f"{url}: {err}")
            if dest.exists() and (dest.stat().st_size < 200 or looks_blocked(dest.read_bytes())):
                dest.unlink()
    raise RuntimeError("；".join(errors))


def looks_blocked(data: bytes) -> bool:
    head = data[:180].lstrip().lower()
    return head.startswith(b"<html") or head.startswith(b"<!doctype") or b"incapsula" in head


def pdf_text(path: Path) -> str:
    out = path.with_suffix(".txt")
    subprocess.run(["pdftotext", "-layout", str(path), str(out)], check=True)
    return out.read_text(encoding="utf-8", errors="replace")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    return digest.hexdigest()


def write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def in_taiwan(lon: float, lat: float) -> bool:
    return 118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5


def normalize_decimals(text: str) -> str:
    return re.sub(r"(\d),(\d)", r"\1.\2", text)


def parse_coords(line: str) -> tuple[float | None, float | None, str]:
    line = normalize_decimals(line)
    lon = lat = None
    raw_bad = ""
    for match in re.finditer(r"\d+\.\d+", line):
        val = float(match.group())
        if 118.0 <= val <= 122.5:
            lon = val
        elif 20.0 <= val <= 26.6:
            if 21.7 <= val <= 26.5:
                lat = val
            else:
                raw_bad = match.group()
    return lon, lat, raw_bad


def town_of(address: str, county: str) -> str:
    text = (address or "").replace("台", "臺")
    county = (county or "").replace("台", "臺")
    rest = text[len(county):] if county and text.startswith(county) else text
    match = re.search(r"([\u4e00-\u9fff]{1,3}[區鄉鎮])", rest)
    if match:
        return match.group(1)
    match = re.search(r"([\u4e00-\u9fff]{1,3}市)", rest)
    return match.group(1) if match else ""


def clean_name(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip(" ,，")
    text = re.sub(r"\s*頁\s*\d+\s*$", "", text)
    return text[:80]


# Official tables put 分類, and sometimes 里別 or 行政區, in columns beside 配售站名稱.
# pdftotext joins those columns onto the name. Strip only those trailing labels.
CATEGORY_LABELS = tuple(sorted({
    "活動中心", "學校", "里民活動場所", "公園", "體育場館", "文化場館", "里辦公處", "市場",
    "政府機關", "生態場館", "賣場", "區公所", "文康中心", "蘇樂辦事處", "廟宇", "寺廟",
    "宮廟", "商號", "教室", "協會", "國小", "圖書館", "機關", "里民服務處", "發展協會",
    "俱樂部", "宗祠", "行政機關", "雜貨店", "體育館", "便利商店", "聯合里辦公處", "公所",
    "托兒所", "派出所", "老人會館", "集會所", "體育場", "社區發展協會", "公家機關",
    "幼兒園", "公廟", "宗教場所", "其他",
}, key=len, reverse=True))


def strip_category_tail(name: str) -> str:
    name = clean_name(name)
    changed = True
    while changed and name:
        changed = False
        for label in CATEGORY_LABELS:
            if name.endswith(" " + label):
                name = name[: -(len(label) + 1)].strip()
                changed = True
                break
            glued = "配售站" + label
            if name.endswith(glued) and len(name) > len(glued):
                name = name[: -len(label)].strip()
                changed = True
                break
    return name


def strip_trailing_place(name: str, address: str) -> str:
    parts = clean_name(name).split(" ")
    if len(parts) < 2:
        return clean_name(name)
    tail = parts[-1]
    core = re.sub(r"\(.*\)$", "", tail)
    if core and core in (address or ""):
        return " ".join(parts[:-1]).strip() or clean_name(name)
    return clean_name(name)


COUNTY_TOKEN = re.compile(r"臺北市|台北市|新北市|桃園市|臺南市|台南市|彰化縣|基隆市|嘉義市|高雄市|高雄巿")
DISTRICT_ROAD = re.compile(r"([\u4e00-\u9fff]{1,3}[區鄉鎮市][\u4e00-\u9fff0-9]{0,12}(?:路|街|道|巷|號))")


def split_name_address(body: str, county: str) -> tuple[str, str]:
    body = clean_name(re.sub(r"\d+\.\d+", " ", body))
    body = re.sub(r"\s+", " ", body).strip()
    starts = [match.start() for match in COUNTY_TOKEN.finditer(body)]
    # A station name may itself begin with the county. Prefer the last county
    # token that is followed by a district and a road or house number.
    chosen = None
    for start in starts:
        tail = body[start:]
        if re.search(r"[區鄉鎮市].{0,16}(?:路|街|道|巷|號|村|里)", tail):
            chosen = start
    if chosen is None and starts and starts[-1] > 0:
        chosen = starts[-1]
    if chosen is None:
        match = DISTRICT_ROAD.search(body)
        if match and match.start() > 0:
            chosen = match.start()
    if chosen:
        name = body[:chosen].strip(" -")
        address = body[chosen:]
        address = re.split(r"\s+\d{1,3}(?:,\d{3})+(?:\s|$)", address)[0]
        address = re.sub(r"\s+\S+/\S+$", "", address)
        return clean_name(name) or clean_name(address), clean_name(address.replace("巿", "市"))
    parts = body.split(" ")
    return clean_name(parts[0]), clean_name(body)


def numbered_rows(text: str) -> list[dict]:
    rows = []
    pending = None
    for raw in text.splitlines():
        line = raw.rstrip()
        match = re.match(r"\s*(\d+)\s+(.*\S)", line)
        if match:
            if pending:
                rows.append(pending)
            pending = {"seq": int(match.group(1)), "text": match.group(2)}
            continue
        if pending and line.strip() and len(line.strip()) < 60 and not re.search(r"序號|經緯度|填報|合計|頁", line):
            pending["text"] += " " + line.strip()
    if pending:
        rows.append(pending)
    return rows


def load_counties() -> dict:
    path = OUT / "boundary-county.geojson"
    data = json.loads(path.read_text(encoding="utf-8"))
    grouped: dict[str, list] = {}
    for feat in data.get("features") or []:
        name = (feat.get("properties") or {}).get("COUNTYNAME") or (feat.get("properties") or {}).get("name")
        if not name or not feat.get("geometry"):
            continue
        grouped.setdefault(name.replace("台", "臺"), []).append(shape(feat["geometry"]))
    return {name: unary_union(geoms).buffer(0.03) for name, geoms in grouped.items()}


def apply_quality(records: list[dict], counties: dict) -> list[dict]:
    buckets: dict[tuple, list] = {}
    for rec in records:
        if rec.get("lon") is None or rec.get("lat") is None:
            continue
        key = (round(rec["lon"], 5), round(rec["lat"], 5))
        buckets.setdefault(key, []).append(rec)
    shared = set()
    for key, group in buckets.items():
        addresses = {re.sub(r"[\s\d,，/].*$", "", rec.get("address") or "") or re.sub(r"\s+", "", rec.get("address") or "") for rec in group}
        streets = {re.sub(r"\s+", "", re.split(r"\s", rec.get("address") or "")[0]) for rec in group}
        addresses = streets
        if len(group) >= 3 and len(addresses) >= 3:
            shared.add(key)
    kept = []
    quarantined = []
    for rec in records:
        lon, lat = rec.get("lon"), rec.get("lat")
        quality = rec.get("coordQuality") or "missing"
        if lon is not None and lat is not None:
            if not in_taiwan(lon, lat):
                quality = "out_of_range"
            else:
                county = (rec.get("county") or "").replace("台", "臺")
                geom = counties.get(county)
                if geom is not None and not geom.contains(Point(lon, lat)):
                    quality = "outside_county"
                elif (round(lon, 5), round(lat, 5)) in shared:
                    quality = "shared_coordinate"
                else:
                    quality = "ok"
        if quality != "ok":
            if lon is not None:
                quarantined.append({**rec, "coordQuality": quality})
            rec = {**rec, "lon": None, "lat": None, "coordQuality": quality if lon is not None else (rec.get("coordQuality") or "missing")}
        else:
            rec = {**rec, "coordQuality": "ok"}
        kept.append(rec)
    return kept, quarantined


def compact(rec: dict) -> dict:
    out = {
        "id": rec["id"],
        "n": rec["name"],
        "a": rec.get("address") or "",
        "c": rec.get("county") or "",
        "s": rec["sourceId"],
        "q": rec.get("coordQuality") or "missing",
    }
    if rec.get("town"):
        out["t"] = rec["town"]
    if rec.get("lon") is not None and rec.get("lat") is not None:
        out["x"] = rec["lon"]
        out["y"] = rec["lat"]
    if rec.get("phone"):
        out["ph"] = rec["phone"]
    if rec.get("grade"):
        out["g"] = rec["grade"]
    if rec.get("alias"):
        out["al"] = rec["alias"]
    return out


def records_from_pdf(text: str, county: str, source_id: str, prefix: str) -> list[dict]:
    records = []
    for index, row in enumerate(numbered_rows(text), start=1):
        lon, lat, raw_bad = parse_coords(row["text"])
        name, address = split_name_address(row["text"], county)
        name = strip_trailing_place(strip_category_tail(name), address)
        if county == "嘉義市":
            # 配售里別 is its own column and may name a village other than the station address.
            name = re.sub(r"\s+\S*里(?:\s*[（(][^）)]*[）)])?\s*$", "", name).strip() or name
        if not name:
            continue
        quality = "ok" if lon is not None and lat is not None else "missing"
        if raw_bad and lat is None:
            quality = "out_of_range"
        records.append({
            "id": f"{prefix}-{index}",
            "name": name,
            "address": address if county in address or address.startswith(county[:2]) else (address or name),
            "county": county,
            "town": town_of(address, county),
            "lon": lon,
            "lat": lat,
            "coordQuality": quality,
            "sourceId": source_id,
            "alias": "配售站 民生必需品",
        })
    return records


def parse_keelung(text: str) -> list[dict]:
    start = text.find("基隆市配售站")
    end = text.find("止血", start)
    chunk = text[start:end if end > start else None]
    records = []
    for row in numbered_rows(chunk):
        if row["seq"] > 80:
            continue
        lon, lat, _ = parse_coords(row["text"])
        body = clean_name(re.sub(r"\d+\.\d+", " ", row["text"]))
        match = re.search(r"(基隆市.+)$", body)
        address = clean_name(match.group(1)) if match else body
        address = re.sub(r"\s+\d+\s+七、.*$", "", address)
        name = clean_name(body[: match.start()]) if match else body
        records.append({
            "id": f"supply-kl-{row['seq']}",
            "name": name,
            "address": address,
            "county": "基隆市",
            "town": town_of(address, "基隆市"),
            "lon": lon,
            "lat": lat,
            "coordQuality": "ok" if lon is not None and lat is not None else "missing",
            "sourceId": "supply-keelung",
            "alias": "配售站 民生必需品",
        })
    return records


def parse_kaohsiung_pdf(text: str, district: str, source_id: str) -> list[dict]:
    records = []
    for row in numbered_rows(text):
        body = clean_name(row["text"])
        matches = list(re.finditer(r"高雄[市巿]", body))
        match = matches[-1] if matches else None
        address = clean_name(body[match.start():].replace("巿", "市")) if match else body
        name = clean_name(body[: match.start()]) if match and match.start() > 0 else clean_name(body)
        if district and name.endswith(" " + district):
            name = name[: -(len(district) + 1)].strip()
        name = strip_category_tail(name)
        records.append({
            "id": f"{source_id}-{row['seq']}",
            "name": name,
            "address": address,
            "county": "高雄市",
            "town": district,
            "lon": None,
            "lat": None,
            "coordQuality": "missing",
            "sourceId": "supply-kaohsiung",
            "alias": "配售站 民生必需品",
        })
    return records


def build_kaohsiung(retrieved: str) -> tuple[list[dict], dict, str | None]:
    page_url = "https://edbkcg.kcg.gov.tw/News_Content.aspx?n=7FA51EBA94DBC9CA&s=72504ECAE3F0DFB9&sms=D9D1BCDDD647EB6E"
    try:
        html = fetch(page_url, RAW / "kaohsiung.html").decode("utf-8", errors="replace")
    except Exception as err:
        return [], {}, f"高雄市配售站分布表頁面無法下載：{err}"
    links = re.findall(r'href="(https://orgws\.kcg\.gov\.tw/[^"]+\.pdf)"[^>]*>([^<]*配售站[^<]*)<', html)
    if not links:
        # Some pages put the label in a nearby cell. Fall back to PDF hrefs whose surrounding text names a district list.
        links = []
        for match in re.finditer(r'href="(https://orgws\.kcg\.gov\.tw/[^"]+\.pdf)"', html):
            window = html[max(0, match.start() - 180): match.end() + 80]
            label = re.sub("<[^>]+>", " ", window)
            if "配售站" in label:
                links.append((match.group(1), label))
    records = []
    used = []
    for index, (url, label) in enumerate(links, start=1):
        label = re.sub(r"\s+", "", label)
        district_match = re.search(r"([\u4e00-\u9fff]{1,3}區)", label)
        district = district_match.group(1) if district_match else ""
        dest = RAW / f"kh-{index:02d}.pdf"
        try:
            fetch(url, dest)
            text = pdf_text(dest)
        except Exception:
            continue
        source_id = f"supply-kh-{index:02d}"
        parsed = parse_kaohsiung_pdf(text, district, source_id)
        if parsed:
            records.extend(parsed)
            used.append(url)
    if not records:
        return [], {}, "高雄市配售站 PDF 已找到頁面，但沒有解析出站點。"
    source = {
        "agency": "高雄市政府經濟發展局",
        "title": "民生必需品配售站分布表",
        "url": page_url,
        "retrievedAt": retrieved,
        "license": HANDBOOK_LICENSE,
        "note": f"上版日期 115-05-26。已下載 {len(used)} 份行政區 PDF。官方表未列座標，只供搜尋，不補點。",
        "downloads": used,
    }
    return records, source, None


def build_supply(retrieved: str, counties: dict) -> tuple[list[dict], list[dict], dict, list[dict]]:
    records = []
    sources = {}
    gaps = list(GAPS)
    for spec in SUPPLY_SOURCES:
        try:
            fetch(spec["url"], RAW / spec["file"])
            text = pdf_text(RAW / spec["file"])
            if spec["kind"] == "keelung":
                parsed = parse_keelung(text)
            else:
                parsed = records_from_pdf(text, spec["county"], spec["id"], spec["id"])
            if len(parsed) < 10:
                raise RuntimeError(f"解析筆數過少：{len(parsed)}")
            records.extend(parsed)
            sources[spec["id"]] = {
                "agency": spec["agency"],
                "title": spec["title"],
                "url": spec.get("page") or spec["url"],
                "download": spec["url"],
                "retrievedAt": retrieved,
                "license": HANDBOOK_LICENSE,
                "note": spec["note"],
                "count": len(parsed),
            }
        except Exception as err:
            gaps.append({"county": spec["county"], "topic": "配售站", "reason": f"官方檔本次未能收錄：{err}"})
    kh_records, kh_source, kh_gap = build_kaohsiung(retrieved)
    if kh_gap:
        gaps.append({"county": "高雄市", "topic": "配售站", "reason": kh_gap})
    else:
        records.extend(kh_records)
        sources["supply-kaohsiung"] = kh_source
        kh_source["count"] = len(kh_records)
    kept, quarantined = apply_quality(records, counties)
    return kept, quarantined, sources, gaps


def kml_records(path: Path, source_id: str, kind: str) -> list[dict]:
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    root = ET.fromstring(raw)
    ns = {"k": "http://www.opengis.net/kml/2.2"}
    records = []
    for mark in root.findall(".//k:Placemark", ns):
        fields = {}
        for item in mark.findall(".//k:SimpleData", ns):
            fields[item.get("name") or ""] = (item.text or "").strip()
        coord = mark.find(".//k:coordinates", ns)
        lon = lat = None
        if coord is not None and coord.text:
            parts = coord.text.strip().split(",")
            if len(parts) >= 2:
                lon, lat = float(parts[0]), float(parts[1])
        site = fields.get("設置地點") or ""
        site_is_coord = bool(re.fullmatch(r"\(?\s*\d+\.\d+\s*,\s*\d+\.\d+\s*\)?", site))
        name = (
            fields.get("名稱")
            or fields.get("學校名稱")
            or fields.get("臨時供水站地點")
            or fields.get("取水地址")
            or ("" if site_is_coord else site)
            or kind
        )
        address = fields.get("地點") or fields.get("地址") or fields.get("臨時供水站地點") or ("" if site_is_coord else site) or fields.get("取水地址") or ""
        district = fields.get("行政區") or ""
        district_name = district.replace("新北市", "").replace("臺北市", "").replace("台北市", "")
        county = "新北市" if "新北" in (district + address) or district_name in NEW_TAIPEI_DISTRICTS else "臺北市"
        status = fields.get("狀態") or ""
        seq = fields.get("項次編號") or str(len(records) + 1)
        records.append({
            "id": f"{source_id}-{seq}",
            "name": name,
            "address": address if address.startswith(("臺北", "台北", "新北")) else (
                f"{district}{address}" if district.startswith(county) else f"{county}{district}{address}"
            ),
            "county": county,
            "town": district.replace("新北市", ""),
            "lon": lon,
            "lat": lat,
            "coordQuality": "ok" if lon is not None and lat is not None else "missing",
            "phone": fields.get("電話") or "",
            "grade": f"{kind}；資料狀態 {status or '未載明'}。開設與否以現場與官方公告為準。",
            "sourceId": source_id,
            "alias": "供水站 緊急供水 取水",
        })
    return records


def build_water(retrieved: str, counties: dict) -> tuple[list[dict], list[dict], dict, list[dict]]:
    records = []
    sources = {}
    gaps = []
    for source_id, title, dataset_id, url, filename, kind in WATER_KML:
        try:
            fetch(url, RAW / filename)
            parsed = kml_records(RAW / filename, source_id, kind)
            if not parsed:
                raise RuntimeError("KML 沒有站點")
            records.extend(parsed)
            sources[source_id] = {
                "agency": "臺北自來水事業處",
                "datasetId": dataset_id,
                "title": title,
                "url": f"https://data.gov.tw/dataset/{dataset_id}",
                "download": url,
                "retrievedAt": retrieved,
                "license": LICENSE,
                "note": "座標取自官方 KML。狀態欄是下載當下的開設狀態，平時多為未開設，不能當成已開放取水。",
                "count": len(parsed),
            }
        except Exception as err:
            gaps.append({"county": "臺北市", "topic": kind, "reason": f"官方 KML 本次未能收錄：{err}"})
    try:
        raw = fetch(
            "https://data.tainan.gov.tw/File/ResourceCsvDownload/2807615a-6ca9-4b65-b084-ab39ba924935",
            RAW / "tainan-water.csv",
        )
        rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
        for index, row in enumerate(rows, start=1):
            village = (row.get("Village") or "").strip()
            street = (row.get("StreetDoorPlate") or "").strip()
            name = (row.get("臨時供水站名稱") or "").strip()
            if not name:
                continue
            address = "臺南市" + village + street
            records.append({
                "id": f"water-tn6-{index}",
                "name": name,
                "address": address,
                "county": "臺南市",
                "town": "",
                "lon": None,
                "lat": None,
                "coordQuality": "missing",
                "grade": (row.get("所別") or "") + "臨時供水站。官方清冊未列座標。",
                "sourceId": "water-tainan-6",
                "alias": "供水站 臨時供水",
            })
        sources["water-tainan-6"] = {
            "agency": "臺南市政府經濟發展局；資料為台灣自來水公司第六區管理處臨時供水站清冊",
            "datasetId": "139281",
            "title": "台灣自來水公司第六區管理處臨時供水站清冊",
            "url": "https://data.gov.tw/dataset/139281",
            "download": "https://data.tainan.gov.tw/File/ResourceCsvDownload/2807615a-6ca9-4b65-b084-ab39ba924935",
            "retrievedAt": retrieved,
            "license": LICENSE,
            "note": "清冊只有地址，沒有座標。本庫不補點。",
            "count": len(rows),
        }
    except Exception as err:
        gaps.append({"county": "臺南市", "topic": "臨時供水站", "reason": f"官方清冊本次未能收錄：{err}"})
    try:
        raw, used = fetch_first(TAICHUNG_WATER_URLS, RAW / "taichung-water.csv")
        rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
        kept_rows = 0
        for index, row in enumerate(rows, start=1):
            name = (row.get("設置地點") or "").strip()
            street = (row.get("地址") or "").strip()
            if not name or not street:
                continue
            address = street if street.startswith(("臺中", "台中")) else "臺中市" + street
            seq = (row.get("編號") or str(index)).strip() or str(index)
            area = (row.get("輪供區域") or "").strip()
            records.append({
                "id": f"water-tc-{seq}",
                "name": name,
                "address": address,
                "county": "臺中市",
                "town": town_of(address, "臺中市"),
                "lon": None,
                "lat": None,
                "coordQuality": "missing",
                "phone": (row.get("連絡電話") or "").strip(),
                "grade": "110年度臨時供水站。官方清冊未列座標，也未列開設狀態。開設與否以現場與官方公告為準。" + (f"輪供區域 {area}。" if area else ""),
                "sourceId": "water-taichung-171196",
                "alias": "供水站 臨時供水 取水",
            })
            kept_rows += 1
        if kept_rows < 10:
            raise RuntimeError(f"可用地址過少：{kept_rows}")
        sources["water-taichung-171196"] = {
            "agency": "臺中市政府經濟發展局；資料為台灣自來水公司第四區管理處臨時供水站",
            "datasetId": "171196",
            "title": "臺中地區災時臨時供水站狀態資訊",
            "url": "https://data.gov.tw/dataset/171196",
            "download": used,
            "retrievedAt": retrieved,
            "license": LICENSE,
            "note": "110年度清冊。只有地址，沒有座標，本庫不補點。聯絡人姓名不收錄。",
            "count": kept_rows,
        }
    except Exception as err:
        gaps.append({"county": "臺中市", "topic": "臨時供水站", "reason": f"官方清冊本次未能收錄：{err}"})
    try:
        raw, used = fetch_first(TAOYUAN_WELL_URLS, RAW / "taoyuan-wells.csv")
        rows = None
        for encoding in ("utf-8-sig", "big5"):
            try:
                parsed = list(csv.DictReader(io.StringIO(raw.decode(encoding))))
            except UnicodeDecodeError:
                continue
            if parsed and "站名" in parsed[0]:
                rows = parsed
                break
        if not rows:
            raise RuntimeError("桃園備用水井清冊無法讀取站名欄")
        kept_rows = 0
        skipped_military = 0
        for row in rows:
            name = (row.get("站名") or "").strip()
            district = (row.get("行政區") or "").strip()
            parcel = (row.get("地籍") or "").strip()
            note = (row.get("備註") or "").strip()
            if not name or not parcel:
                continue
            if "國軍" in name:
                skipped_military += 1
                continue
            address = parcel if parcel.startswith("桃園") else "桃園市" + district + parcel
            records.append({
                "id": "water-ty-well-" + str(row.get("編號") or kept_rows + 1),
                "name": name,
                "address": address,
                "county": "桃園市",
                "town": district,
                "lon": None,
                "lat": None,
                "coordQuality": "missing",
                "grade": "備用水井取水點。官方註記：" + (note or "未載明") + "。平時未開設，不能當成現在可以取水。官方清冊未列座標。",
                "sourceId": "water-taoyuan-25939",
                "alias": "供水站 備用水井 取水點",
            })
            kept_rows += 1
        if kept_rows < 10:
            raise RuntimeError(f"可用取水點過少：{kept_rows}")
        sources["water-taoyuan-25939"] = {
            "agency": "桃園市政府水務局",
            "datasetId": "25939",
            "title": "桃園市備用水井取水點資料",
            "url": "https://data.gov.tw/dataset/25939",
            "download": used,
            "retrievedAt": retrieved,
            "license": LICENSE,
            "note": "官方註記為視災變中心發布訊息後啟動。清冊只有地籍地址，沒有座標，本庫不補點。" + (f"另有 {skipped_military} 筆站名指向軍事設施，未收錄。" if skipped_military else ""),
            "count": kept_rows,
        }
    except Exception as err:
        gaps.append({"county": "桃園市", "topic": "備用水井取水點", "reason": f"官方清冊本次未能收錄：{err}"})
    kept, quarantined = apply_quality(records, counties)
    return kept, quarantined, sources, gaps


def build_gas(retrieved: str) -> tuple[list[dict], dict]:
    url = "https://vipmbr.cpc.com.tw/openData/getStationInfo"
    raw = fetch(url, RAW / "cpc-stations.json", timeout=90)
    rows = json.loads(raw.decode("utf-8"))
    records = []
    for row in rows:
        kind = str(row.get("類別") or "")
        if kind not in ("自營站", "加盟站"):
            continue
        try:
            lon = float(row.get("經度"))
            lat = float(row.get("緯度"))
        except (TypeError, ValueError):
            lon = lat = None
        county = str(row.get("縣市") or "").replace("台", "臺")
        town = str(row.get("鄉鎮區") or "")
        address = str(row.get("地址") or "")
        full = address if address.startswith(county) else county + town + address
        quality = "ok" if lon is not None and lat is not None and in_taiwan(lon, lat) else "missing"
        records.append({
            "id": "gas-" + str(row.get("站代號") or len(records) + 1),
            "name": str(row.get("站名") or "").strip(),
            "address": full,
            "county": county,
            "town": town,
            "lon": lon if quality == "ok" else None,
            "lat": lat if quality == "ok" else None,
            "coordQuality": quality,
            "phone": str(row.get("電話") or ""),
            "grade": kind + ("；營業中" if str(row.get("營業中")) == "1" else "；營業狀態 " + str(row.get("營業中"))),
            "sourceId": "gas-cpc-6065",
            "alias": "加油站 中油",
        })
    source = {
        "agency": "台灣中油股份有限公司",
        "datasetId": "6065",
        "title": "台灣中油公司加油站服務資訊",
        "url": "https://data.gov.tw/dataset/6065",
        "download": url,
        "retrievedAt": retrieved,
        "license": LICENSE,
        "note": "只收自營站與加盟站。漁船站未納入。這不是全國所有品牌加油站。選用下載，不計入核心資料包。",
        "count": len(records),
    }
    return records, source


def refresh_manifest(retrieved: str, supply: list, water: list, gas: list, sources_extra: dict, gaps: list) -> dict:
    sources_path = OUT / "sources.json"
    sources = json.loads(sources_path.read_text(encoding="utf-8"))
    sources.update(sources_extra)
    write_json(sources_path, sources)

    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["version"] = datetime.now(TAIPEI).strftime("%Y.%m.%d") + "-8"
    manifest["generatedAt"] = datetime.now(TAIPEI).isoformat(timespec="seconds")
    for key, rows, filename in (
        ("supply", supply, "supply.json"),
        ("water", water, "water.json"),
        ("gas", gas, "gas.json"),
    ):
        manifest["layers"][key] = {
            "file": filename,
            "count": len(rows),
            "withPoint": sum(1 for rec in rows if rec.get("lon") is not None),
            "withoutPoint": sum(1 for rec in rows if rec.get("lon") is None),
            "quarantined": 0,
        }
    manifest["layerSources"]["supply"] = {"agency": "各地方政府公開配售站清冊", "retrievedAt": retrieved, "license": HANDBOOK_LICENSE}
    manifest["layerSources"]["water"] = {"agency": "臺北自來水事業處；臺南市政府經濟發展局；臺中市政府經濟發展局；桃園市政府水務局", "retrievedAt": retrieved, "license": LICENSE}
    manifest["layerSources"]["gas"] = {"agency": "台灣中油股份有限公司", "datasetId": "6065", "retrievedAt": retrieved, "license": LICENSE}
    manifest["supplyGaps"] = gaps
    optional = set(manifest.get("optionalFiles") or [])
    optional.update(["fault-zones.geojson", "gas.json"])
    manifest["optionalFiles"] = sorted(optional)
    notes = manifest.setdefault("notes", [])
    for note in (
        "配售站只收本次能下載的官方縣市清冊。沒有座標的站點只供搜尋。官方座標落在縣市界外，或同一座標被三個以上不同地址共用時，保留原文供搜尋，不上地圖。",
        "臺北供水站座標取自臺北自來水事業處 KML。下載當下狀態多為未開設，開設與否以現場與官方公告為準。",
        "臺中臨時供水站與桃園備用水井取水點只有官方地址，沒有座標，只供搜尋。桃園清冊註記視災變中心發布訊息後啟動。",
        "中油加油站是選用下載，只含中油自營站與加盟站。",
    ):
        if note not in notes:
            notes.append(note)

    files = []
    for path in sorted(OUT.glob("*")):
        if path.is_file() and path.name != "manifest.json":
            files.append({
                "path": path.name,
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
                "optional": path.name in optional,
            })
    manifest["files"] = files
    manifest["totalDataBytes"] = sum(item["bytes"] for item in files if not item.get("optional"))
    manifest["optionalDataBytes"] = sum(item["bytes"] for item in files if item.get("optional"))
    for key, filename in (("supply", "supply.json"), ("water", "water.json"), ("gas", "gas.json")):
        path = OUT / filename
        manifest["layers"][key]["bytes"] = path.stat().st_size
        manifest["layers"][key]["sha256"] = sha256_file(path)
        quarantine = OUT / f"{key}-quarantine.json"
        if quarantine.exists():
            manifest["layers"][key]["quarantined"] = json.loads(quarantine.read_text(encoding="utf-8")).get("count", 0)
    write_json(manifest_path, manifest)
    return manifest


def main() -> None:
    retrieved = datetime.now(TAIPEI).strftime("%Y-%m-%d")
    counties = load_counties()
    supply, supply_q, supply_sources, gaps = build_supply(retrieved, counties)
    water, water_q, water_sources, water_gaps = build_water(retrieved, counties)
    gaps.extend(water_gaps)
    gas, gas_source = build_gas(retrieved)
    write_json(OUT / "supply.json", {"layer": "supply", "crs": "EPSG:4326", "count": len(supply), "records": [compact(rec) for rec in supply]})
    write_json(OUT / "water.json", {"layer": "water", "crs": "EPSG:4326", "count": len(water), "records": [compact(rec) for rec in water]})
    write_json(OUT / "gas.json", {"layer": "gas", "crs": "EPSG:4326", "count": len(gas), "records": [compact(rec) for rec in gas]})
    write_json(OUT / "supply-quarantine.json", {"count": len(supply_q), "records": supply_q})
    write_json(OUT / "water-quarantine.json", {"count": len(water_q), "records": water_q})
    sources = {**supply_sources, **water_sources, "gas-cpc-6065": gas_source}
    manifest = refresh_manifest(retrieved, supply, water, gas, sources, gaps)
    if ASSETS.exists():
        shutil.copytree(OUT, ASSETS, dirs_exist_ok=True)
    from packs import build_packs
    build_packs()
    print(json.dumps({
        "supply": len(supply),
        "supplyWithPoint": sum(1 for rec in supply if rec.get("lon") is not None),
        "supplyQuarantined": len(supply_q),
        "water": len(water),
        "waterWithPoint": sum(1 for rec in water if rec.get("lon") is not None),
        "gas": len(gas),
        "gaps": len(gaps),
        "version": manifest["version"],
        "totalDataBytes": manifest["totalDataBytes"],
        "optionalDataBytes": manifest["optionalDataBytes"],
        "supplyBytes": (OUT / "supply.json").stat().st_size,
        "waterBytes": (OUT / "water.json").stat().st_size,
        "gasBytes": (OUT / "gas.json").stat().st_size,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
