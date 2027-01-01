#!/usr/bin/env python3
"""Fetch official Taiwan open data and build offline bundles.

Re-run from the repository root:
    python3 pipeline/build.py

Downloads are cached under pipeline/raw/. Normalized bundles and a SHA-256
manifest are written to app/public/data/. Handbook PDFs go to
app/public/handbooks/.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import quote

from basemap import build_basemap

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw"
WORK = ROOT / "pipeline" / "work"
SNAPSHOTS = ROOT / "pipeline" / "snapshots" / "airraid"
OUT = ROOT / "app" / "public" / "data"
HANDBOOKS = ROOT / "app" / "public" / "handbooks"
TAIPEI = timezone(timedelta(hours=8))
LICENSE = "政府資料開放授權條款－第1版"
LICENSE_URL = "https://data.gov.tw/license"
UA = "Mozilla/5.0 (compatible; offline-prep-pipeline/1.0; +https://data.gov.tw/)"

# Taiwan including Kinmen and Lienchiang. Used to detect swapped lat/lon.
LON_MIN, LON_MAX = 118.0, 122.2
LAT_MIN, LAT_MAX = 21.7, 26.5

AIR_RAID = [
    # dataset id, county, agency
    ("151681", "臺北市", "臺北市政府警察局"),
    ("123701", "新北市", "新北市政府警察局"),
    ("151818", "桃園市", "桃園市政府警察局"),
    ("169476", "臺中市", "臺中市政府警察局"),
    ("151677", "臺南市", "臺南市政府警察局"),
    ("151751", "高雄市", "高雄市政府警察局"),
    ("167234", "基隆市", "基隆市政府警察局"),
    ("151608", "宜蘭縣", "宜蘭縣政府警察局"),
    ("92430", "新竹市", "新竹市政府"),
    ("109340", "新竹縣", "新竹縣政府警察局"),
    ("175041", "苗栗縣", "苗栗縣政府警察局"),
    ("151769", "彰化縣", "彰化縣警察局"),
    ("151011", "南投縣", "南投縣政府警察局"),
    ("37544", "雲林縣", "雲林縣警察局"),
    ("151561", "嘉義市", "嘉義市政府警察局"),
    ("122729", "嘉義縣", "嘉義縣警察局"),
    ("151578", "屏東縣", "屏東縣政府警察局"),
    ("166468", "花蓮縣", "花蓮縣警察局"),
    ("173142", "臺東縣", "臺東縣警察局"),
    ("150913", "澎湖縣", "澎湖縣政府警察局"),
    ("151745", "連江縣", "連江縣警察局"),
    ("151666", "高雄市", "內政部警政署高雄港務警察總隊"),
    ("151667", "花蓮縣", "內政部警政署花蓮港務警察總隊"),
    ("151668", "臺中市", "內政部警政署臺中港務警察總隊"),
    ("151669", "基隆市", "內政部警政署基隆港務警察總隊"),
    ("161583", "全國", "內政部警政署保安警察第二總隊"),
    ("161584", "全國", "內政部警政署航空警察局"),
    ("161585", "全國", "內政部警政署國道公路警察局"),
    ("161586", "全國", "內政部警政署鐵路警察局"),
]

FLOOD_COUNTIES = [
    "KeelungCity", "TaipeiCity", "NewTaipeiCity", "TaoyuanCity", "HsinchuCity",
    "HsinchuCounty", "MiaoliCounty", "TaichungCity", "NantouCounty", "ChanghuaCounty",
    "YunlinCounty", "ChiayiCity", "ChiayiCounty", "TainanCity", "KaohsiungCity",
    "PingtungCounty", "YilanCounty", "HualienCounty", "TaitungCounty", "KinmenCounty",
    "PenghuCounty", "RenjiCounty",
]

NLSC = {
    "county": "https://maps.nlsc.gov.tw/download/" + quote("縣市界線(TWD97經緯度).zip"),
    "town": "https://maps.nlsc.gov.tw/download/" + quote("鄉鎮市區界線(TWD97經緯度).zip"),
    "village": "https://maps.nlsc.gov.tw/download/" + quote("村(里)界(TWD97經緯度).zip"),
}

NPA_POLICE_ODS = (
    "https://www.npa.gov.tw/ch/app/data/doc?module=liaison"
    "&detailNo=1362326648816406528&type=s"
)

HANDBOOK_FILES = [
    {
        "id": "handbook-defense",
        "title": "全民國防應變手冊",
        "agency": "國防部全民防衛動員署",
        "page": "https://aode.mnd.gov.tw/Unit/Content/1801?unitId=418",
        "url": "https://aode.mnd.gov.tw/DownloadHandler.ashx?unitId=418&contentId=1801&uploadId=11984",
        "file": "quanmin-guofang-yingbian-shouce.pdf",
        "license": "待查證（官方公開 PDF，本庫僅提供原檔下載與逐字摘錄，不改寫）",
    },
    {
        "id": "handbook-crisis",
        "title": "當危機來臨時：臺灣全民安全指引",
        "agency": "國防部全民防衛動員署",
        "page": "https://aode.mnd.gov.tw/Unit/Content/1801?unitId=418",
        "url": "https://aode.mnd.gov.tw/DownloadHandler.ashx?unitId=418&contentId=1801&uploadId=11986",
        "file": "dang-weiji-lai-lin-shi.pdf",
        "license": "待查證（官方公開 PDF，本庫僅提供原檔下載與逐字摘錄，不改寫）",
    },
]


def now_taipei() -> datetime:
    return datetime.now(TAIPEI)


def log(msg: str) -> None:
    print(msg, flush=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def looks_like_html(data: bytes) -> bool:
    head = data[:200].lstrip().lower()
    return head.startswith(b"<!doctype") or head.startswith(b"<html") or head.startswith(b"<head")


def curl_download(url: str, dest: Path, timeout: int = 90) -> tuple[bool, str]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    cmd = [
        "curl", "-fsSL", "--retry", "2", "--retry-delay", "2",
        "--connect-timeout", "18", "--max-time", str(timeout),
        "-A", UA, "-o", str(tmp), url,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not tmp.exists() or tmp.stat().st_size == 0:
        if tmp.exists():
            tmp.unlink()
        err = (proc.stderr or proc.stdout or f"curl exit {proc.returncode}").strip().splitlines()
        return False, err[-1] if err else f"curl exit {proc.returncode}"
    data = tmp.read_bytes()[:400]
    if looks_like_html(data) and dest.suffix.lower() not in {".html", ".htm"}:
        tmp.unlink()
        return False, "response was HTML, not the data file"
    tmp.replace(dest)
    return True, "ok"


def fetch_json(url: str) -> dict | list | None:
    proc = subprocess.run(
        ["curl", "-fsSL", "--connect-timeout", "18", "--max-time", "40", "-A", UA, url],
        capture_output=True,
    )
    if proc.returncode != 0:
        return None
    try:
        return json.loads(proc.stdout.decode("utf-8"))
    except json.JSONDecodeError:
        return None


def dataset_detail(nid: str) -> dict:
    data = fetch_json(f"https://data.gov.tw/api/front/dataset/detail?nid={nid}")
    if not isinstance(data, dict):
        return {}
    return data.get("payload") or data.get("result") or {}


def resource_urls(nid: str) -> list[dict]:
    payload = dataset_detail(nid)
    resources = payload.get("resources") or payload.get("distribution") or []
    out = []
    for res in resources:
        url = res.get("url") or res.get("resourceDownloadUrl")
        quality = res.get("quality_download") or {}
        out.append({
            "format": (res.get("file_format") or res.get("format") or "").upper(),
            "url": url,
            "quality": quality,
            "desc": res.get("resource_description") or res.get("description") or "",
        })
    return out


def download_first(urls: list[str], dest: Path, timeout: int = 90) -> dict:
    errors = []
    for url in urls:
        if not url:
            continue
        ok, msg = curl_download(url, dest, timeout=timeout)
        if ok:
            return {"ok": True, "url": url, "bytes": dest.stat().st_size, "path": str(dest)}
        errors.append({"url": url, "error": msg})
        log(f"  miss {url[:110]} :: {msg}")
    return {"ok": False, "errors": errors}


def quality_urls(nid: str, prefer: tuple[str, ...] = ("csv", "json", "xml")) -> list[str]:
    urls = []
    for res in resource_urls(nid):
        q = res.get("quality") or {}
        for key in prefer:
            if key in q and q[key] not in urls:
                urls.append(q[key])
        for key, val in q.items():
            if val and val not in urls:
                urls.append(val)
    return urls


def origin_urls(nid: str) -> list[str]:
    urls = []
    for res in resource_urls(nid):
        if res.get("url"):
            urls.append(res["url"])
    return urls


def in_taiwan(lon: float, lat: float) -> bool:
    return LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX


def parse_float(value) -> float | None:
    if value is None:
        return None
    text = str(value).strip().replace(",", "")
    if not text or text.upper() in {"N/A", "NA", "NULL", "-", "無"}:
        return None
    try:
        num = float(text)
    except ValueError:
        return None
    if not math.isfinite(num):
        return None
    return num


def normalize_lonlat(lon_raw, lat_raw) -> tuple[float | None, float | None, str]:
    """Return WGS84 lon, lat and a quality flag.

    Detects swapped fields with a Taiwan bounding box. Does not guess a
    location when both interpretations fall outside the box.
    """
    lon = parse_float(lon_raw)
    lat = parse_float(lat_raw)
    if lon is None or lat is None:
        return None, None, "missing"
    if lon == 0 and lat == 0:
        return None, None, "outlier"
    if in_taiwan(lon, lat):
        return round(lon, 6), round(lat, 6), "ok"
    if in_taiwan(lat, lon):
        return round(lat, 6), round(lon, 6), "fixed_swapped"
    return None, None, "outlier"


def parse_pair(text: str) -> tuple[float | None, float | None, str]:
    if not text:
        return None, None, "missing"
    nums = re.findall(r"[-+]?\d+(?:\.\d+)?", str(text))
    if len(nums) < 2:
        return None, None, "missing"
    a, b = float(nums[0]), float(nums[1])
    # Prefer the interpretation that lands in Taiwan. Field names are unreliable.
    if in_taiwan(b, a):
        return round(b, 6), round(a, 6), "ok"  # lat, lon
    if in_taiwan(a, b):
        return round(a, 6), round(b, 6), "ok"  # lon, lat
    return normalize_lonlat(a, b)


def twd97_to_wgs84(x: float, y: float) -> tuple[float, float, str]:
    from pyproj import Transformer

    candidates = []
    for epsg in (3826, 3825):
        transformer = Transformer.from_crs(epsg, 4326, always_xy=True)
        lon, lat = transformer.transform(x, y)
        candidates.append((lon, lat, epsg))
        if in_taiwan(lon, lat):
            return round(lon, 6), round(lat, 6), f"converted_epsg{epsg}"
    lon, lat, epsg = candidates[0]
    return round(lon, 6), round(lat, 6), "outlier"


def decode_bytes(data: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "cp950", "big5"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


HEADER_TOKENS = (
    "建築物名稱", "電腦編號", "緯度", "經度", "緯經度", "經緯度", "地址",
    "BuildingName", "LatitudeAndLongitude", "SerialNum",
    "避難收容處所名稱", "場所名稱", "AEDID", "消防隊名稱",
)


def spreadsheet_csv(path: Path, layer: str | None = None) -> Path:
    WORK.mkdir(parents=True, exist_ok=True)
    stamp = f"{path.resolve()}:{layer or ''}:{path.stat().st_mtime_ns}:{path.stat().st_size}"
    csv_path = WORK / (hashlib.sha256(stamp.encode()).hexdigest()[:16] + ".csv")
    if csv_path.exists() and csv_path.stat().st_size > 0:
        return csv_path
    cmd = ["ogr2ogr", "-f", "CSV", str(csv_path), str(path)]
    if layer:
        cmd.append(layer)
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not csv_path.exists() or csv_path.stat().st_size == 0:
        raise RuntimeError((proc.stderr or proc.stdout or "ogr2ogr failed").strip())
    return csv_path


def header_score(cells: list[str]) -> int:
    joined = "".join(cells)
    return sum(1 for token in HEADER_TOKENS if token.lower() in joined.lower())


def rows_from_csv_text(text: str) -> list[dict]:
    parsed = list(csv.reader(io.StringIO(text)))
    header_idx = None
    best = 0
    for i, row in enumerate(parsed[:12]):
        score = header_score([str(cell) for cell in row])
        if score > best:
            best = score
            header_idx = i
    if header_idx is None or best < 2:
        # Fall back to the first line that looks like a wide CSV header.
        lines = text.splitlines()
        start = 0
        for i, line in enumerate(lines[:5]):
            if line.count(",") >= 3:
                start = i
                break
        reader = csv.DictReader(io.StringIO("\n".join(lines[start:])))
        rows = []
        for row in reader:
            clean = {}
            for key, val in row.items():
                if key is None:
                    continue
                clean[str(key).strip().lstrip("\ufeff")] = "" if val is None else str(val).strip()
            if any(clean.values()):
                rows.append(clean)
        return rows
    headers = [str(cell).strip().lstrip("\ufeff") for cell in parsed[header_idx]]
    rows = []
    for row in parsed[header_idx + 1:]:
        if not any(str(cell).strip() for cell in row):
            continue
        # Skip a second header line, such as Yilan's subtype labels.
        if header_score([str(cell) for cell in row]) >= 2 and not any(
            parse_float(cell) is not None and abs(parse_float(cell) or 0) > 20 for cell in row
        ):
            continue
        clean = {}
        for i, key in enumerate(headers):
            if not key:
                continue
            clean[key] = str(row[i]).strip() if i < len(row) and row[i] is not None else ""
        if any(clean.values()):
            rows.append(clean)
    return rows


def read_table(path: Path, layer: str | None = None) -> list[dict]:
    suffix = path.suffix.lower()
    if suffix in {".ods", ".xlsx", ".xls"}:
        path = spreadsheet_csv(path, layer)
    data = path.read_bytes()
    stripped = data.lstrip()
    if stripped[:1] in (b"[", b"{"):
        parsed = json.loads(decode_bytes(data))
        if isinstance(parsed, dict):
            for key in ("data", "result", "records", "rows"):
                if isinstance(parsed.get(key), list):
                    parsed = parsed[key]
                    break
        if not isinstance(parsed, list):
            raise ValueError(f"JSON table expected in {path}")
        return [{str(k).strip(): v for k, v in row.items()} for row in parsed if isinstance(row, dict)]
    return rows_from_csv_text(decode_bytes(data))


def pick(row: dict, names: tuple[str, ...]) -> str:
    lower = {k.lower(): v for k, v in row.items()}
    for name in names:
        if name in row and str(row[name]).strip():
            return str(row[name]).strip()
        if name.lower() in lower and str(lower[name.lower()]).strip():
            return str(lower[name.lower()]).strip()
    # fuzzy contains
    for key, val in row.items():
        for name in names:
            if name and name in key and str(val).strip():
                return str(val).strip()
    return ""


def source_block(agency: str, dataset_id: str, dataset_url: str, download_url: str,
                 retrieved: str, data_date: str, license_name: str = LICENSE) -> dict:
    attribution = (
        f"{agency}「{dataset_id}」，{license_name}。"
        f"資料來源：{dataset_url}"
    )
    return {
        "agency": agency,
        "datasetId": dataset_id,
        "datasetUrl": dataset_url,
        "downloadUrl": download_url,
        "retrievedAt": retrieved,
        "dataDate": data_date,
        "license": license_name,
        "licenseUrl": LICENSE_URL if license_name == LICENSE else "",
        "attribution": attribution,
    }


def read_json_file(path: Path):
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        # Some official shapefiles declare UTF-8 but truncate a few DBF
        # characters mid-sequence. Prefer UTF-8 replacement over a CP950
        # fallback that turns otherwise-correct Chinese into mojibake.
        utf = raw.decode("utf-8", errors="replace")
        if utf.count("\ufffd") <= max(40, len(utf) // 2000):
            text = utf
        else:
            text = raw.decode("cp950", errors="replace")
    return json.loads(text)


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def dedupe(records: list[dict]) -> list[dict]:
    seen = set()
    out = []
    for rec in records:
        key = (
            rec.get("name", ""),
            rec.get("address", ""),
            rec.get("lon"),
            rec.get("lat"),
            rec.get("sourceId", ""),
        )
        if key in seen:
            continue
        seen.add(key)
        out.append(rec)
    return uniquify_ids(out)


def uniquify_ids(records: list[dict]) -> list[dict]:
    """Keep distinct places even when an official file reuses the same facility id."""
    seen: dict[str, int] = {}
    for rec in records:
        base = str(rec.get("id") or "")
        count = seen.get(base, 0) + 1
        seen[base] = count
        if count > 1:
            rec["id"] = f"{base}-{count}"
    return records


def quarantine_split(records: list[dict]) -> tuple[list[dict], list[dict]]:
    good, bad = [], []
    for rec in records:
        if rec.get("lon") is None or rec.get("lat") is None or rec.get("coordQuality") in {"missing", "outlier"}:
            bad.append(rec)
        else:
            good.append(rec)
    return good, bad


# ---------------------------------------------------------------------------
# Fetch
# ---------------------------------------------------------------------------

def fetch_all(retrieved: str) -> dict:
    RAW.mkdir(parents=True, exist_ok=True)
    report = {"retrievedAt": retrieved, "downloads": {}, "failures": []}

    def grab(key: str, urls: list[str], filename: str, timeout: int = 90) -> Path | None:
        dest = RAW / filename
        if dest.exists() and dest.stat().st_size > 0 and not looks_like_html(dest.read_bytes()[:200]):
            previous = {}
            prev_path = WORK / "fetch-report.json"
            if prev_path.exists():
                try:
                    previous = json.loads(prev_path.read_text(encoding="utf-8")).get("downloads", {}).get(key, {})
                except json.JSONDecodeError:
                    previous = {}
            url = previous.get("url") if previous.get("url") and not str(previous.get("url")).startswith("cache:") else (urls[0] if urls else "")
            report["downloads"][key] = {"ok": True, "url": url, "bytes": dest.stat().st_size, "cached": True}
            log(f"cache {key} ({dest.stat().st_size} bytes)")
            return dest
        log(f"fetch {key}")
        result = download_first(urls, dest, timeout=timeout)
        report["downloads"][key] = result
        if not result["ok"]:
            report["failures"].append({"key": key, "errors": result.get("errors", [])})
            return None
        return dest

    # Shelters
    shelter_urls = origin_urls("73242") or [
        "https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/ED6CF735-6C03-4573-A882-72C1BEC799CB/resource/54550E2F-4567-4C8F-BD2E-E54E9D0386B8/download"
    ]
    grab("shelters", shelter_urls + quality_urls("73242"), "shelters.csv")

    # AED: official host first, then the data.gov.tw quality mirror of the same dataset.
    aed_urls = origin_urls("12063") + quality_urls("12063", prefer=("csv",))
    grab("aed", aed_urls, "aed.csv", timeout=120)

    # Fire and EOC
    fire_urls = []
    eoc_urls = []
    for res in resource_urls("5969"):
        desc = res.get("desc") or ""
        if res.get("format") == "CSV" and "應變" in desc:
            eoc_urls.append(res["url"])
        elif res.get("format") == "CSV":
            fire_urls.append(res["url"])
    if not fire_urls:
        fire_urls = ["https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/57F3DD1D-A40E-49A6-8410-57303B2FF87E/resource/C38B7AC2-E7F3-4DD5-A3F3-88E623B55924/download"]
    if not eoc_urls:
        eoc_urls = ["https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/57F3DD1D-A40E-49A6-8410-57303B2FF87E/resource/A570EB3B-AF83-41F2-9E38-D114B0AB1F32/download"]
    grab("fire", fire_urls + quality_urls("5969"), "fire.csv")
    grab("eoc", eoc_urls, "eoc.csv")

    # Police: TGOS first, then NPA liaison ODS (same agency, public file).
    police_urls = origin_urls("5958") + [NPA_POLICE_ODS] + quality_urls("5958")
    grab("police", police_urls, "police.bin", timeout=120)

    # Boundaries: TGOS first, then NLSC official download of the same boundary products.
    for key, nid in (("county", "7442"), ("town", "7441"), ("village", "7438")):
        grab(f"boundary-{key}", origin_urls(nid) + [NLSC[key]], f"boundary-{key}.zip", timeout=180)

    # Debris and landslide
    debris_urls = origin_urls("176526") or [
        "https://data.moa.gov.tw/OpenData/GetOpenDataFile.aspx?id=J73&FileType=SHP&RID=71085"
    ]
    slide_urls = origin_urls("176528") or [
        "https://data.moa.gov.tw/OpenData/GetOpenDataFile.aspx?id=J75&FileType=SHP&RID=66657"
    ]
    grab("debris", debris_urls, "debris.zip", timeout=120)
    grab("landslide", slide_urls, "landslide.zip", timeout=120)

    # Flood catalog and scenario files
    catalog_urls = quality_urls("25766", prefer=("json",)) + origin_urls("25766")
    grab("flood-catalog", catalog_urls, "flood-catalog.json")
    gic_ok = False
    for scenario, fname in (("24h350", "flood_350mm_24hr"), ("24h650", "flood_650mm_24hr")):
        url = f"https://gic.wra.gov.tw/gis/gic/API/Google/DownLoad.aspx?fname={fname}&filetype=SHP"
        path = grab(f"flood-gic-{scenario}", [url], f"flood-gic-{scenario}.zip", timeout=60)
        if path:
            gic_ok = True
    report["floodGic"] = gic_ok
    if not gic_ok:
        base = "https://fhy.wra.gov.tw/disaster/Uploads/Download/" + quote("淹水潛勢圖圖災資料") + "/SHP/"
        for slug in FLOOD_COUNTIES:
            grab(f"flood-fhy-{slug}", [base + f"{slug}-SHP.zip"], f"flood-fhy-{slug}.zip", timeout=120)

    # Air-raid county files. Alternate URLs are the same agency's official files
    # listed on data.gov.tw or the county open-data portal.
    air_raid_alt = {
        "37544": [
            "https://opendata.yunlin.gov.tw/Common/OpenDataFileHit.ashx?fsn=903FFD7658D30967",
        ],
        "122729": [
            "https://ws-tm.cyhg.gov.tw/001/Upload/1330/relfile/13620/252901/fc53db76-3b96-4f07-8fcf-da8233401d93.csv",
        ],
    }
    for nid, county, agency in AIR_RAID:
        urls = origin_urls(nid) + air_raid_alt.get(nid, []) + quality_urls(nid, prefer=("csv", "json"))
        # keep a stable extension; parser sniffs content
        grab(f"airraid-{nid}", urls, f"airraid-{nid}.bin", timeout=90)

    # Handbooks
    HANDBOOKS.mkdir(parents=True, exist_ok=True)
    for book in HANDBOOK_FILES:
        dest = HANDBOOKS / book["file"]
        if dest.exists() and dest.stat().st_size > 10000:
            report["downloads"][book["id"]] = {"ok": True, "url": "cache", "bytes": dest.stat().st_size, "cached": True}
            continue
        log(f"fetch {book['id']}")
        result = download_first([book["url"]], dest, timeout=120)
        report["downloads"][book["id"]] = result
        if not result["ok"]:
            report["failures"].append({"key": book["id"], "errors": result.get("errors", [])})

    write_json(WORK / "fetch-report.json", report)
    return report


# ---------------------------------------------------------------------------
# Normalize points
# ---------------------------------------------------------------------------

def county_from_text(text: str, fallback: str = "") -> str:
    text = text or ""
    names = [
        "臺北市", "台北市", "新北市", "桃園市", "臺中市", "台中市", "臺南市", "台南市",
        "高雄市", "基隆市", "新竹市", "嘉義市", "新竹縣", "苗栗縣", "彰化縣", "南投縣",
        "雲林縣", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "台東縣", "澎湖縣",
        "金門縣", "連江縣",
    ]
    for name in names:
        if name in text:
            return name.replace("台", "臺")
    return fallback.replace("台", "臺")


def build_shelters(report: dict, retrieved: str) -> tuple[list[dict], list[dict]]:
    path = RAW / "shelters.csv"
    if not path.exists():
        return [], []
    dl = report["downloads"].get("shelters", {})
    src = source_block(
        "內政部消防署", "73242", "https://data.gov.tw/dataset/73242",
        dl.get("url", ""), retrieved, "詮釋資料更新 2025-12-16",
    )
    records, bad = [], []
    for row in read_table(path):
        lon, lat, quality = normalize_lonlat(pick(row, ("經度",)), pick(row, ("緯度",)))
        county_town = pick(row, ("縣市及鄉鎮市區",))
        rec = {
            "id": "shelter-" + pick(row, ("序號",)),
            "type": "shelter",
            "name": pick(row, ("避難收容處所名稱",)),
            "address": pick(row, ("避難收容處所地址",)),
            "county": county_from_text(county_town, county_town),
            "town": county_town,
            "village": pick(row, ("村里",)),
            "lon": lon,
            "lat": lat,
            "capacity": pick(row, ("預計收容人數",)),
            "hazards": pick(row, ("適用災害類別",)),
            "phone": pick(row, ("管理人電話",)),
            "indoor": pick(row, ("室內",)),
            "outdoor": pick(row, ("室外",)),
            "vulnerable": pick(row, ("適合避難弱者安置",)),
            "coordQuality": quality,
            "sourceId": "73242",
            "source": src,
        }
        (records if quality not in {"missing", "outlier"} else bad).append(rec)
    return dedupe(records), bad


def coords_from_row(row: dict) -> tuple[float | None, float | None, str]:
    pair = pick(row, ("緯經度", "經緯度", "經緯度座標", "LatitudeAndLongitude"))
    if pair:
        return parse_pair(pair)
    lat = pick(row, ("緯度", "latitude", "lat", "地點LAT", "Y"))
    lon = pick(row, ("經度", "longitude", "lng", "lon", "地點LNG", "X"))
    if lat or lon:
        return normalize_lonlat(lon, lat)
    return None, None, "missing"


def snapshot_catalog() -> dict:
    path = SNAPSHOTS / "sources.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8")).get("datasets") or {}


def apply_airraid_snapshots(report: dict) -> None:
    """Use committed official snapshots when a live county download is missing."""
    RAW.mkdir(parents=True, exist_ok=True)
    for nid, info in snapshot_catalog().items():
        dest = RAW / f"airraid-{nid}.bin"
        src = SNAPSHOTS / info["file"]
        if not src.exists():
            continue
        digest = sha256_file(src)
        if digest != info["sha256"]:
            raise SystemExit(f"snapshot hash mismatch for {nid}: {digest}")
        live_ok = dest.exists() and dest.stat().st_size > 0 and not looks_like_html(dest.read_bytes()[:200])
        if live_ok and sha256_file(dest) != digest:
            continue
        if not live_ok:
            shutil.copy(src, dest)
        report.setdefault("downloads", {})[f"airraid-{nid}"] = {
            "ok": True,
            "url": info["downloadUrl"],
            "bytes": dest.stat().st_size,
            "snapshot": True,
            "retrievedAt": info["retrievedAt"],
            "sha256": digest,
            "pageUrl": info.get("pageUrl", ""),
        }
        report["failures"] = [
            item for item in report.get("failures", [])
            if item.get("key") != f"airraid-{nid}"
        ]
        log(f"snapshot airraid-{nid} ({dest.stat().st_size} bytes)")


def spreadsheet_kind(path: Path) -> str:
    with zipfile.ZipFile(path) as archive:
        names = set(archive.namelist())
    if "[Content_Types].xml" in names:
        return ".xlsx"
    return ".ods"


def build_airraid(report: dict, retrieved: str) -> tuple[list[dict], list[dict], list[dict]]:
    records, bad, gaps = [], [], []
    snapshots = snapshot_catalog()
    for nid, county, agency in AIR_RAID:
        path = RAW / f"airraid-{nid}.bin"
        dl = report["downloads"].get(f"airraid-{nid}", {})
        snap = snapshots.get(nid)
        if not (snap and path.exists() and sha256_file(path) == snap["sha256"]):
            snap = None
        if not path.exists():
            reason = {
                "37544": "官方主機 HTTP 403，未使用非官方鏡像",
                "122729": "官方主機 TLS 失敗，替代資料集無法取得，未使用非官方鏡像",
            }.get(nid, "download failed")
            gaps.append({"datasetId": nid, "county": county, "agency": agency, "reason": reason})
            continue
        head = path.read_bytes()[:8]
        table_path = path
        layer = (snap or {}).get("sheet")
        if head.startswith(b"PK"):
            ext = spreadsheet_kind(path)
            sniff = RAW / f"airraid-{nid}{ext}"
            if not sniff.exists() or sniff.stat().st_size != path.stat().st_size:
                shutil.copy(path, sniff)
            table_path = sniff
        elif head.lstrip()[:1] in (b"[", b"{"):
            sniff = RAW / f"airraid-{nid}.json"
            if not sniff.exists() or sniff.stat().st_size != path.stat().st_size:
                shutil.copy(path, sniff)
            table_path = sniff
        try:
            rows = read_table(table_path, layer=layer)
        except Exception as exc:
            gaps.append({"datasetId": nid, "county": county, "agency": agency, "reason": f"parse failed: {exc}"})
            continue
        src = source_block(
            agency, nid, f"https://data.gov.tw/dataset/{nid}",
            (snap or {}).get("downloadUrl") or dl.get("url", ""),
            (snap or {}).get("retrievedAt") or retrieved,
            (snap or {}).get("dataDate") or "見資料集頁面詮釋資料",
        )
        if snap:
            src["snapshot"] = True
            src["snapshotFile"] = snap["file"]
            src["snapshotSha256"] = snap["sha256"]
            if snap.get("pageUrl"):
                src["pageUrl"] = snap["pageUrl"]
            if snap.get("note"):
                src["note"] = snap["note"]
                src["attribution"] = src["attribution"] + " " + snap["note"]
        kept = 0
        for i, row in enumerate(rows, start=1):
            lon, lat, quality = coords_from_row(row)
            name = pick(row, ("建築物名稱", "BuildingName", "類別", "名稱", "category"))
            if name in {"—", "-", "－", "無", "N/A"}:
                name = ""
            address = pick(row, ("地址", "座落", "避難收容處所地址", "address", "Address"))
            if not address:
                parts = [
                    pick(row, ("縣市", "縣(市)")),
                    pick(row, ("鄉鎮市區",)),
                    pick(row, ("村里別", "里別", "村里")),
                    pick(row, ("地址(街道名稱)", "地址_路", "地址_街")),
                    pick(row, ("地址_段",)),
                    pick(row, ("地址(巷)", "地址_巷")),
                    pick(row, ("地址(弄)", "地址_弄")),
                    pick(row, ("地址(號)", "地址_號")),
                    pick(row, ("地址(附號)",)),
                ]
                address = "".join(p for p in parts if p and p.upper() != "N/A")
            if not name and not address:
                continue
            rec = {
                "id": f"airraid-{nid}-" + (pick(row, ("電腦編號", "編號", "number", "SerialNum")) or str(i)),
                "type": "airraid",
                "name": name or address,
                "address": address,
                "county": county_from_text(address + pick(row, ("縣市", "縣（市）", "縣(市)")), county if county != "全國" else ""),
                "town": pick(row, ("鄉鎮市區",)),
                "village": pick(row, ("村里別", "里別", "village", "村里", "Village")),
                "lon": lon,
                "lat": lat,
                "capacity": pick(row, ("可容納人數", "容量人數", "分配容量", "新計算容量", "capacity", "Capacity", "容量")),
                "floor": pick(row, ("地下樓層數", "地下避難樓層", "地下避難樓層數", "避難樓層", "避難所在之地下樓層數", "floor", "BasementLevelsNum")),
                "category": pick(row, ("類別", "category", "Category")),
                "coordQuality": quality,
                "sourceId": nid,
                "source": src,
            }
            if quality in {"missing", "outlier"}:
                bad.append(rec)
            else:
                records.append(rec)
                kept += 1
        log(f"  airraid {nid} {county}: kept {kept} / rows {len(rows)}")
        if kept == 0:
            gaps.append({"datasetId": nid, "county": county, "agency": agency, "reason": "no usable coordinates"})
    return dedupe(records), bad, gaps


def build_aed(report: dict, retrieved: str) -> tuple[list[dict], list[dict]]:
    path = RAW / "aed.csv"
    if not path.exists():
        return [], []
    dl = report["downloads"].get("aed", {})
    src = source_block(
        "衛生福利部", "12063", "https://data.gov.tw/dataset/12063",
        dl.get("url", ""), retrieved, "每日更新；本次下載日為準",
    )
    records, bad = [], []
    for row in read_table(path):
        lon, lat, quality = normalize_lonlat(pick(row, ("地點LNG",)), pick(row, ("地點LAT",)))
        place = pick(row, ("場所名稱",))
        spot = pick(row, ("AED放置地點", "AED地點描述"))
        rec = {
            "id": "aed-" + (pick(row, ("AEDID",)) or pick(row, ("場所ID",))),
            "type": "aed",
            "name": place,
            "address": pick(row, ("場所地址",)) or spot,
            "county": county_from_text(pick(row, ("場所縣市",)), pick(row, ("場所縣市",))),
            "town": pick(row, ("場所區域",)),
            "village": "",
            "lon": lon,
            "lat": lat,
            "placement": spot,
            "hours": pick(row, ("開放使用時間備註",)),
            "phone": pick(row, ("開放時間緊急連絡電話",)),
            "coordQuality": quality,
            "sourceId": "12063",
            "source": src,
        }
        (records if quality not in {"missing", "outlier"} else bad).append(rec)
    return dedupe(records), bad


def build_fire(report: dict, retrieved: str) -> tuple[list[dict], list[dict], dict]:
    path = RAW / "fire.csv"
    note = {"columnSays": "X座標_TWD97TM121 / Y座標_TWD97TM121", "interpretedAs": "", "sample": None}
    if not path.exists():
        return [], [], note
    dl = report["downloads"].get("fire", {})
    src = source_block(
        "內政部消防署", "5969", "https://data.gov.tw/dataset/5969",
        dl.get("url", ""), retrieved, "詮釋資料更新 2025-12-16",
    )
    rows = read_table(path)
    # Verify whether values are already lon/lat despite the TWD97 column title.
    samples = []
    for row in rows[:20]:
        x = parse_float(pick(row, ("X座標_TWD97TM121", "X")))
        y = parse_float(pick(row, ("Y座標_TWD97TM121", "Y")))
        if x is not None and y is not None:
            samples.append((x, y))
    lonlat_like = sum(1 for x, y in samples if in_taiwan(x, y) or in_taiwan(y, x))
    note["sample"] = samples[:3]
    note["interpretedAs"] = "WGS84 lon/lat" if lonlat_like >= max(1, len(samples) // 2) else "TWD97 TM2"
    records, bad = [], []
    for i, row in enumerate(rows, start=1):
        name = pick(row, ("消防隊名稱", "名稱"))
        if not name:
            continue
        x = pick(row, ("X座標_TWD97TM121", "經度", "X"))
        y = pick(row, ("Y座標_TWD97TM121", "緯度", "Y"))
        if note["interpretedAs"].startswith("WGS84"):
            lon, lat, quality = normalize_lonlat(x, y)
        else:
            xf, yf = parse_float(x), parse_float(y)
            if xf is None or yf is None:
                lon, lat, quality = None, None, "missing"
            else:
                lon, lat, quality = twd97_to_wgs84(xf, yf)
                if quality == "outlier":
                    lon, lat, quality2 = normalize_lonlat(x, y)
                    quality = quality2
        address = pick(row, ("地址",))
        rec = {
            "id": f"fire-{i}",
            "type": "fire",
            "name": name,
            "address": address,
            "county": county_from_text(address + name),
            "town": "",
            "village": "",
            "lon": lon,
            "lat": lat,
            "phone": pick(row, ("聯絡電話", "電話")),
            "coordQuality": quality,
            "sourceId": "5969",
            "source": src,
        }
        (records if quality not in {"missing", "outlier"} else bad).append(rec)
    return dedupe(records), bad, note


def build_eoc(report: dict, retrieved: str) -> tuple[list[dict], list[dict]]:
    path = RAW / "eoc.csv"
    if not path.exists():
        return [], []
    dl = report["downloads"].get("eoc", {})
    src = source_block(
        "內政部消防署", "5969", "https://data.gov.tw/dataset/5969",
        dl.get("url", ""), retrieved, "詮釋資料更新 2025-12-16",
    )
    records, bad = [], []
    for i, row in enumerate(read_table(path), start=1):
        name = pick(row, ("名稱",))
        if not name:
            continue
        lon, lat, quality = normalize_lonlat(pick(row, ("經度",)), pick(row, ("緯度",)))
        address = pick(row, ("地址",))
        rec = {
            "id": f"eoc-{i}",
            "type": "eoc",
            "name": name,
            "address": address,
            "county": county_from_text(address + name),
            "town": "",
            "village": "",
            "lon": lon,
            "lat": lat,
            "phone": pick(row, ("電話",)),
            "coordQuality": quality,
            "sourceId": "5969",
            "source": src,
        }
        (records if quality not in {"missing", "outlier"} else bad).append(rec)
    return dedupe(records), bad


def build_police(report: dict, retrieved: str) -> tuple[list[dict], list[dict], dict]:
    path = RAW / "police.bin"
    note = {"crs": "", "download": report["downloads"].get("police", {})}
    if not path.exists():
        return [], [], note
    head = path.read_bytes()[:4]
    table = path
    if head.startswith(b"PK"):
        # zip or ods
        if zipfile.is_zipfile(path):
            with zipfile.ZipFile(path) as zf:
                names = zf.namelist()
            if any(n.endswith(".csv") for n in names):
                zdir = WORK / "police-zip"
                if zdir.exists():
                    shutil.rmtree(zdir)
                zdir.mkdir(parents=True)
                with zipfile.ZipFile(path) as zf:
                    zf.extractall(zdir)
                csvs = list(zdir.rglob("*.csv"))
                table = csvs[0] if csvs else path
            else:
                ods = RAW / "police.ods"
                shutil.copy(path, ods)
                table = ods
    rows = read_table(table)
    dl = report["downloads"].get("police", {})
    used = dl.get("url", "")
    agency = "內政部警政署"
    src = source_block(
        agency, "5958", "https://data.gov.tw/dataset/5958",
        used, retrieved, "警政署公開檔；座標為 TWD97 二度分帶",
    )
    records, bad = [], []
    converted = 0
    for i, row in enumerate(rows, start=1):
        name = pick(row, ("中文單位名稱", "單位", "名稱"))
        if not name:
            continue
        x = parse_float(pick(row, ("POINT_X", "X", "經度")))
        y = parse_float(pick(row, ("POINT_Y", "Y", "緯度")))
        if x is None or y is None:
            lon, lat, quality = None, None, "missing"
        elif in_taiwan(x, y):
            lon, lat, quality = round(x, 6), round(y, 6), "ok"
        elif x > 1000 and y > 1000:
            lon, lat, quality = twd97_to_wgs84(x, y)
            converted += 1
        else:
            lon, lat, quality = normalize_lonlat(x, y)
        address = pick(row, ("地址",))
        county = county_from_text(pick(row, ("縣市",)) + address, pick(row, ("縣市",)))
        rec = {
            "id": f"police-{i}",
            "type": "police",
            "name": name,
            "address": address,
            "county": county,
            "town": "",
            "village": "",
            "lon": lon,
            "lat": lat,
            "phone": pick(row, ("電話",)),
            "coordQuality": quality,
            "sourceId": "5958",
            "source": src,
        }
        (records if quality not in {"missing", "outlier"} else bad).append(rec)
    note["crs"] = "TWD97 TM2 converted to WGS84" if converted else "already geographic or mixed"
    note["converted"] = converted
    note["rows"] = len(rows)
    return dedupe(records), bad, note


# ---------------------------------------------------------------------------
# Vectors
# ---------------------------------------------------------------------------

def unzip_to(archive: Path, dest: Path) -> None:
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    with zipfile.ZipFile(archive) as zf:
        zf.extractall(dest)


def find_shp(folder: Path, prefer: str | None = None) -> Path | None:
    shps = list(folder.rglob("*.shp"))
    if not shps:
        return None
    if prefer:
        matched = [shp for shp in shps if prefer.lower() in shp.name.lower()]
        if matched:
            return max(matched, key=lambda p: p.stat().st_size)
    return max(shps, key=lambda p: p.stat().st_size)


def ogr_to_geojson(src: Path, dest: Path, simplify: float | None, where: str | None = None, s_srs: str | None = None) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        dest.unlink()
    cmd = [
        "ogr2ogr", "-f", "GeoJSON", "-t_srs", "EPSG:4326",
        "-lco", "COORDINATE_PRECISION=5",
        "-skipfailures",
    ]
    if s_srs:
        cmd += ["-s_srs", s_srs]
    if simplify:
        cmd += ["-simplify", str(simplify)]
    if where:
        cmd += ["-where", where]
    cmd += [str(dest), str(src)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not dest.exists():
        raise RuntimeError(proc.stderr or proc.stdout)


def slim_geojson(path: Path, keep: tuple[str, ...], extra: dict) -> int:
    data = read_json_file(path)
    features = []
    for feat in data.get("features") or []:
        props = feat.get("properties") or {}
        slim = {k: props.get(k) for k in keep if props.get(k) not in (None, "")}
        slim.update(extra)
        geom = feat.get("geometry")
        if not geom:
            continue
        features.append({"type": "Feature", "properties": slim, "geometry": geom})
    data["features"] = features
    write_json(path, data)
    return len(features)


def build_boundaries(report: dict, retrieved: str) -> dict:
    counts = {}
    specs = [
        ("county", "boundary-county.zip", "TOWN_MOI", 0.0004, ("COUNTYNAME", "COUNTYCODE", "COUNTYID")),
        ("town", "boundary-town.zip", "TOWN_MOI", 0.00035, ("TOWNNAME", "TOWNCODE", "COUNTYNAME", "COUNTYCODE")),
        ("village", "boundary-village.zip", "VILLAGE", 0.0016, ("VILLNAME", "VILLCODE", "TOWNNAME", "COUNTYNAME")),
    ]
    # fix county prefer token
    specs[0] = ("county", "boundary-county.zip", "COUNTY", 0.0005, ("COUNTYNAME", "COUNTYCODE", "COUNTYID"))
    for key, filename, prefer, simplify, keep in specs:
        archive = RAW / filename
        if not archive.exists():
            counts[key] = 0
            continue
        folder = WORK / f"boundary-{key}"
        unzip_to(archive, folder)
        shp = find_shp(folder, prefer)
        if not shp:
            counts[key] = 0
            continue
        dest = OUT / f"boundary-{key}.geojson"
        ogr_to_geojson(shp, dest, simplify)
        dl = report["downloads"].get(f"boundary-{key}", {})
        # Source metadata is stored once in the manifest, not repeated on every polygon.
        extra = {}
        # discover actual field names if expected ones are absent
        sample = read_json_file(dest)
        props = (sample.get("features") or [{}])[0].get("properties") or {}
        present = tuple(k for k in keep if k in props)
        if not present:
            present = tuple(list(props.keys())[:4])
        counts[key] = slim_geojson(dest, present, extra)
        log(f"  boundary {key}: {counts[key]} features, {dest.stat().st_size} bytes")
    return counts


def build_hazard_polygons(report: dict, retrieved: str) -> dict:
    counts = {}
    jobs = [
        ("debris", "debris.zip", "176526", "農業部", ("Debrisno", "County", "Town", "Vill", "Address", "Risk", "Res_Class"), 0.00015),
        ("landslide", "landslide.zip", "176528", "農業部", ("Islno", "County", "Town", "Vill", "Address", "Risk", "TRes_Class"), 0.00012),
    ]
    for key, filename, nid, agency, keep, simplify in jobs:
        archive = RAW / filename
        if not archive.exists():
            counts[key] = 0
            continue
        folder = WORK / key
        unzip_to(archive, folder)
        shp = find_shp(folder)
        dest = OUT / f"{key}.geojson"
        ogr_to_geojson(shp, dest, simplify)
        dl = report["downloads"].get(key, {})
        extra = {}
        counts[key] = slim_geojson(dest, keep, extra)
        log(f"  {key}: {counts[key]} features, {dest.stat().st_size} bytes")
    return counts


def drop_small_parts(geometry: dict | None, min_m2: float) -> dict | None:
    if not geometry:
        return None
    from shapely.geometry import mapping, shape
    from shapely.validation import make_valid

    geom = make_valid(shape(geometry))
    if geom.is_empty:
        return None

    def area_m2(poly) -> float:
        lat = poly.centroid.y
        return abs(poly.area) * 111320 * (111320 * math.cos(math.radians(lat)))

    def keep_poly(poly):
        return poly if poly.geom_type == "Polygon" and area_m2(poly) >= min_m2 else None

    kept = []
    if geom.geom_type == "Polygon":
        item = keep_poly(geom)
        if item:
            kept.append(item)
    elif geom.geom_type == "MultiPolygon":
        kept.extend(p for p in geom.geoms if area_m2(p) >= min_m2)
    elif geom.geom_type == "GeometryCollection":
        for part in geom.geoms:
            if part.geom_type == "Polygon" and area_m2(part) >= min_m2:
                kept.append(part)
            elif part.geom_type == "MultiPolygon":
                kept.extend(p for p in part.geoms if area_m2(p) >= min_m2)
    if not kept:
        return None
    merged = kept[0] if len(kept) == 1 else geom.__class__(kept) if geom.geom_type == "MultiPolygon" else kept[0]
    if len(kept) > 1:
        from shapely.geometry import MultiPolygon
        merged = MultiPolygon(kept)
    simplified = merged.simplify(0.0004, preserve_topology=True)
    return mapping(simplified)


def scenario_from_name(name: str) -> str | None:
    n = name.lower().replace("_", "").replace("-", "")
    if "24" in n and "650" in n:
        return "24h650"
    if "24" in n and "350" in n:
        return "24h350"
    return None


def build_flood(report: dict, retrieved: str) -> dict:
    counts = {"24h350": 0, "24h650": 0}
    sources_used = []
    merged = {"24h350": [], "24h650": []}

    def ingest_shp(shp: Path, scenario: str, county_slug: str, download_url: str) -> None:
        tmp = WORK / f"flood-{scenario}-{county_slug}.geojson"
        prj = shp.with_suffix(".prj")
        fallback = None if prj.exists() else ("EPSG:3825" if county_slug == "KinmenCounty" else "EPSG:3826")
        # Flood shapefiles are in TWD97 TM metres. Simplify in metres, then drop
        # fragments smaller than 1 hectare so the phone bundle stays usable.
        gpkg = WORK / f"flood-{scenario}-{county_slug}.gpkg"
        if gpkg.exists():
            gpkg.unlink()
        cmd = ["ogr2ogr", "-f", "GPKG", "-simplify", "80"]
        if fallback:
            # Keep metre units so the 80 m simplify tolerance stays meaningful.
            cmd += ["-s_srs", fallback, "-t_srs", fallback]
        cmd += [str(gpkg), str(shp)]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr or proc.stdout)
        ogr_to_geojson(gpkg, tmp, simplify=None)
        data = read_json_file(tmp)
        for feat in data.get("features") or []:
            props = feat.get("properties") or {}
            depth = props.get("type") or props.get("flood_dept") or props.get("GRIDCODE") or ""
            geometry = drop_small_parts(feat.get("geometry"), min_m2=10000)
            if not geometry:
                continue
            merged[scenario].append({
                "type": "Feature",
                "properties": {
                    "scenario": scenario,
                    "depth": depth,
                    "countySlug": county_slug,
                },
                "geometry": geometry,
            })

    gic_used = False
    for scenario in ("24h350", "24h650"):
        archive = RAW / f"flood-gic-{scenario}.zip"
        if archive.exists() and zipfile.is_zipfile(archive):
            folder = WORK / f"flood-gic-{scenario}"
            unzip_to(archive, folder)
            shp = find_shp(folder)
            if shp:
                ingest_shp(shp, scenario, "national", report["downloads"].get(f"flood-gic-{scenario}", {}).get("url", ""))
                gic_used = True
                sources_used.append(str(archive))
    if not gic_used:
        for slug in FLOOD_COUNTIES:
            archive = RAW / f"flood-fhy-{slug}.zip"
            if not archive.exists() or not zipfile.is_zipfile(archive):
                continue
            folder = WORK / f"flood-fhy-{slug}"
            try:
                unzip_to(archive, folder)
            except zipfile.BadZipFile:
                continue
            dl = report["downloads"].get(f"flood-fhy-{slug}", {})
            found = set()
            for shp in folder.rglob("*.shp"):
                scenario = scenario_from_name(shp.stem)
                if not scenario:
                    continue
                ingest_shp(shp, scenario, slug, dl.get("url", ""))
                found.add(scenario)
            if found:
                sources_used.append(slug)
            else:
                log(f"  flood {slug}: no 24h350/24h650 layer")

    for scenario, features in merged.items():
        dest = OUT / f"flood-{scenario}.geojson"
        write_json(dest, {"type": "FeatureCollection", "features": features})
        counts[scenario] = len(features)
        log(f"  flood {scenario}: {len(features)} features, {dest.stat().st_size} bytes")
    counts["sources"] = sources_used
    counts["via"] = "gic-national" if gic_used else "fhy-county-scenario-shp"
    return counts


def handbook_search_docs(retrieved: str) -> list[dict]:
    docs = []
    for book in HANDBOOK_FILES:
        pdf = HANDBOOKS / book["file"]
        if not pdf.exists():
            continue
        txt = WORK / (book["id"] + ".txt")
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=False)
        if not txt.exists():
            continue
        raw = txt.read_text(encoding="utf-8", errors="replace")
        pages = raw.split("\f")
        for i, page in enumerate(pages, start=1):
            text = re.sub(r"[ \t]+", " ", page).strip()
            if len(text) < 40:
                continue
            docs.append({
                "id": f"{book['id']}-p{i}",
                "kind": "handbook",
                "title": f"{book['title']} 第 {i} 頁",
                "text": text,
                "page": i,
                "sourceTitle": book["title"],
                "agency": book["agency"],
                "url": book["page"],
                "file": f"handbooks/{book['file']}",
                "retrievedAt": retrieved,
                "license": book["license"],
                "verbatim": True,
            })
    return docs


def compact_point(rec: dict) -> dict:
    out = {
        "id": rec["id"],
        "n": rec.get("name") or "",
        "a": rec.get("address") or "",
        "c": rec.get("county") or "",
        "x": rec.get("lon"),
        "y": rec.get("lat"),
        "s": rec.get("sourceId") or "",
    }
    quality = rec.get("coordQuality") or ""
    if quality and quality != "ok":
        out["q"] = quality
    optional = {
        "town": "t",
        "village": "v",
        "capacity": "cap",
        "phone": "ph",
        "hazards": "hz",
        "floor": "fl",
        "placement": "pl",
        "hours": "hr",
        "grade": "g",
        "geocode": "gc",
    }
    for src, dst in optional.items():
        if rec.get(src):
            out[dst] = rec[src]
    return out


def restore_quarantined_for_search(records: list[dict], quarantined: list[dict]) -> list[dict]:
    """Keep a quarantined place searchable, without putting the rejected point on the map."""
    kept_ids = {rec.get("id") for rec in records}
    restored = list(records)
    for rec in quarantined:
        if rec.get("id") in kept_ids:
            continue
        held = dict(rec)
        held["lon"] = None
        held["lat"] = None
        note = "座標未通過縣市範圍檢查，已隔離，不標在地圖上，仍保留供搜尋。"
        held["geocode"] = ((held.get("geocode") or "") + " " + note).strip()
        restored.append(held)
        kept_ids.add(held.get("id"))
    return restored


def quarantine_county_mismatches(records: list[dict], quarantined: list[dict]) -> tuple[list[dict], list[dict]]:
    """Move points far outside their named county into quarantine.

    Official source coordinates are kept as published. A point is not moved.
    It is withheld from the map when it lies more than 8 km outside the
    official county polygon named on the record.
    """
    path = OUT / "boundary-county.geojson"
    if not path.exists():
        return records, quarantined
    from shapely.geometry import Point, shape
    from shapely.validation import make_valid

    polys = {}
    for feat in json.loads(path.read_text(encoding="utf-8")).get("features") or []:
        name = ((feat.get("properties") or {}).get("COUNTYNAME") or "").replace("台", "臺")
        if name:
            polys[name] = make_valid(shape(feat["geometry"]))
    names = sorted(polys, key=len, reverse=True)
    kept = []
    moved = 0
    for rec in records:
        county = (rec.get("county") or "").replace("台", "臺")
        match = next((name for name in names if county == name or county.startswith(name)), "")
        lon, lat = rec.get("lon"), rec.get("lat")
        if not match or lon is None or lat is None:
            kept.append(rec)
            continue
        dist_m = polys[match].distance(Point(float(lon), float(lat))) * 111000
        if dist_m > 8000:
            bad = dict(rec)
            bad["coordQuality"] = "county_mismatch"
            quarantined.append(bad)
            moved += 1
        else:
            kept.append(rec)
    if moved:
        log(f"  county mismatch quarantined: {moved}")
    return kept, quarantined


def bundle_points(name: str, records: list[dict], quarantined: list[dict], sources: dict) -> dict:
    for rec in records:
        src = rec.get("source")
        if src and rec.get("sourceId"):
            sources[rec["sourceId"]] = src
    path = OUT / f"{name}.json"
    write_json(path, {
        "layer": name,
        "crs": "EPSG:4326",
        "count": len(records),
        "records": [compact_point(rec) for rec in records],
    })
    qpath = OUT / f"{name}-quarantine.json"
    write_json(qpath, {
        "layer": name,
        "count": len(quarantined),
        "records": [compact_point(rec) for rec in quarantined],
    })
    return {
        "file": path.name,
        "count": len(records),
        "quarantined": len(quarantined),
        "bytes": path.stat().st_size,
        "sha256": sha256_file(path),
        "quarantineFile": qpath.name,
        "quarantineSha256": sha256_file(qpath),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-fetch", action="store_true", help="reuse cached downloads and the previous fetch report")
    args = parser.parse_args()
    retrieved_dt = now_taipei()
    retrieved = retrieved_dt.strftime("%Y-%m-%d")
    version = retrieved_dt.strftime("%Y.%m.%d") + "-6"
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)

    log("== fetch ==")
    if args.skip_fetch and (WORK / "fetch-report.json").exists():
        report = json.loads((WORK / "fetch-report.json").read_text(encoding="utf-8"))
        log("skip fetch; using cached report")
    else:
        report = fetch_all(retrieved)
    apply_airraid_snapshots(report)

    log("== normalize points ==")
    shelters, shelter_bad = build_shelters(report, retrieved)
    airraid, airraid_bad, airraid_gaps = build_airraid(report, retrieved)
    aed, aed_bad = build_aed(report, retrieved)
    fire, fire_bad, fire_note = build_fire(report, retrieved)
    eoc, eoc_bad = build_eoc(report, retrieved)
    police, police_bad, police_note = build_police(report, retrieved)

    log("== boundaries and hazards ==")
    boundary_counts = build_boundaries(report, retrieved)
    hazard_counts = build_hazard_polygons(report, retrieved)
    flood_counts = build_flood(report, retrieved)

    from extra_layers import build_extra_layers

    log("== extra official layers ==")
    extra = build_extra_layers(retrieved)

    log("== county coordinate check ==")
    shelters, shelter_bad = quarantine_county_mismatches(shelters, shelter_bad)
    airraid, airraid_bad = quarantine_county_mismatches(airraid, airraid_bad)
    aed, aed_bad = quarantine_county_mismatches(aed, aed_bad)
    fire, fire_bad = quarantine_county_mismatches(fire, fire_bad)
    eoc, eoc_bad = quarantine_county_mismatches(eoc, eoc_bad)
    police, police_bad = quarantine_county_mismatches(police, police_bad)
    extra["assembly"], extra["assemblyBad"] = quarantine_county_mismatches(extra["assembly"], extra["assemblyBad"])
    extra["assembly"] = restore_quarantined_for_search(extra["assembly"], extra["assemblyBad"])
    mapped_shelters = [rec for rec in extra["shelter"] if rec.get("lon") is not None]
    unmapped_shelters = [rec for rec in extra["shelter"] if rec.get("lon") is None]
    mapped_shelters, extra["shelterBad"] = quarantine_county_mismatches(mapped_shelters, extra["shelterBad"])
    extra["shelter"] = restore_quarantined_for_search(mapped_shelters + unmapped_shelters, extra["shelterBad"])
    mapped_hospitals = [rec for rec in extra["hospitals"] if rec.get("lon") is not None]
    unmapped_hospitals = [rec for rec in extra["hospitals"] if rec.get("lon") is None]
    mapped_hospitals, extra["hospitalBad"] = quarantine_county_mismatches(mapped_hospitals, extra["hospitalBad"])
    extra["hospitals"] = restore_quarantined_for_search(mapped_hospitals + unmapped_hospitals, extra["hospitalBad"])
    extra["hospitalStats"]["withPoint"] = sum(1 for rec in extra["hospitals"] if rec.get("lon") is not None)
    extra["hospitalStats"]["countyMismatch"] = sum(1 for rec in extra["hospitalBad"] if rec.get("coordQuality") == "county_mismatch")

    sources = {}
    layers = {
        "shelters": bundle_points("shelters", shelters, shelter_bad, sources),
        "airraid": bundle_points("airraid", airraid, airraid_bad, sources),
        "aed": bundle_points("aed", aed, aed_bad, sources),
        "fire": bundle_points("fire", fire, fire_bad, sources),
        "eoc": bundle_points("eoc", eoc, eoc_bad, sources),
        "police": bundle_points("police", police, police_bad, sources),
        "nuclearAssembly": bundle_points("nuclear-assembly", extra["assembly"], extra["assemblyBad"], sources),
        "nuclearShelter": bundle_points("nuclear-shelter", extra["shelter"], extra["shelterBad"], sources),
        "hospitals": bundle_points("hospitals", extra["hospitals"], extra["hospitalBad"], sources),
    }
    write_json(OUT / "sources.json", sources)

    log("== handbook text for search ==")
    docs = handbook_search_docs(retrieved)
    docs_path = OUT / "handbook-pages.json"
    write_json(docs_path, {"count": len(docs), "pages": docs})

    log("== offline basemap ==")
    basemap_info = build_basemap()

    files = []
    optional_names = {"fault-zones.geojson", "gas.json", "flood-24h650.geojson", "tsunami-shelters.json", "nuclear-routes.json"}
    for path in sorted(OUT.glob("*")):
        if path.is_file() and path.name != "manifest.json":
            files.append({
                "path": path.name,
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
                "optional": path.name in optional_names,
            })
    handbook_files = []
    for book in HANDBOOK_FILES:
        pdf = HANDBOOKS / book["file"]
        if pdf.exists():
            handbook_files.append({
                **book,
                "bytes": pdf.stat().st_size,
                "sha256": sha256_file(pdf),
                "retrievedAt": retrieved,
            })

    swapped = sum(1 for rec in airraid if rec.get("coordQuality") == "fixed_swapped")
    manifest = {
        "name": "離線防災資料包",
        "version": version,
        "generatedAt": retrieved_dt.isoformat(timespec="seconds"),
        "crs": "EPSG:4326",
        "license": LICENSE,
        "licenseUrl": LICENSE_URL,
        "staleAfterDays": 180,
        "disclaimer": "本資料供防災準備參考，不能取代官方警報與指示。地圖與地點可能有誤差，請以現場標示與官方公告為準。",
        "layers": layers,
        "boundaries": boundary_counts,
        "hazards": hazard_counts,
        "flood": flood_counts,
        "handbookPages": len(docs),
        "airRaidGaps": airraid_gaps,
        "airRaidSwappedFixed": swapped,
        "fireCoordinateCheck": fire_note,
        "policeCoordinateCheck": police_note,
        "fetchFailures": report.get("failures", []),
        "files": files,
        "handbooks": handbook_files,
        "totalDataBytes": sum(f["bytes"] for f in files if not f.get("optional")),
        "optionalDataBytes": sum(f["bytes"] for f in files if f.get("optional")),
        "optionalFiles": [f["path"] for f in files if f.get("optional")],
        "nuclear": {
            "assembly": layers["nuclearAssembly"]["count"],
            "shelter": layers["nuclearShelter"]["count"],
            "shelterWithoutPoint": sum(1 for rec in extra["shelter"] if rec.get("lon") is None),
        },
        "epz": extra["epz"],
        "hospitals": extra["hospitalStats"],
        "faults": extra["faults"],
        "airRaidRetries": extra["fetch"].get("airraidRetries"),
        "basemap": basemap_info,
        "layerSources": {
            "boundary-county": {"agency": "內政部國土測繪中心", "datasetId": "7442", "retrievedAt": retrieved, "license": LICENSE},
            "boundary-town": {"agency": "內政部國土測繪中心", "datasetId": "7441", "retrievedAt": retrieved, "license": LICENSE},
            "boundary-village": {"agency": "內政部國土測繪中心", "datasetId": "7438", "retrievedAt": retrieved, "license": LICENSE},
            "debris": {"agency": "農業部", "datasetId": "176526", "retrievedAt": retrieved, "license": LICENSE},
            "landslide": {"agency": "農業部", "datasetId": "176528", "retrievedAt": retrieved, "license": LICENSE},
            "flood": {"agency": "經濟部水利署", "datasetId": "25766", "retrievedAt": retrieved, "license": LICENSE, "note": "僅供防災整備，不得作為土地使用管制依據。成果具不確定性。"},
            "basemap": {"agency": "內政部國土測繪中心", "datasetId": "33384", "retrievedAt": retrieved, "license": LICENSE},
            "nuclear-assembly": {"agency": "核能安全委員會", "datasetId": "102114", "retrievedAt": retrieved, "license": LICENSE},
            "nuclear-shelter": {"agency": "核能安全委員會", "datasetId": "102434", "retrievedAt": retrieved, "license": LICENSE},
            "epz": {"agency": "核能安全委員會", "datasetId": "GL000149", "retrievedAt": retrieved, "license": "官方公告村里名單；範圍由本庫套疊國土測繪中心村里界產生", "announcementDate": "111-02-10", "reviewDate": "114-07-16", "url": "https://erss.nusc.gov.tw/law/LawContent.aspx?id=GL000149"},
            "hospitals": {"agency": "衛生福利部", "datasetId": "急救責任醫院分區名單", "retrievedAt": retrieved, "license": "官方公開名單；地址取自衛福部醫療機構與人員基本資料", "url": "https://www.mohw.gov.tw/dl-97025-23d029a4-14c2-4ae9-a057-7a32d3885839.html", "listDate": "115-04-29"},
            "fault-zones": {"agency": "經濟部地質調查及礦業管理中心", "datasetId": "27744", "retrievedAt": retrieved, "license": LICENSE, "note": "活動斷層地質敏感區是範圍，不是斷層線。"},
        },
        "notes": [
            "底圖使用官方行政區界線向量。可另下載國土測繪中心臺灣通用電子地圖 MBTiles 裁切檔，未使用 WMTS 圖磚。",
            "村里界為控制手機資料量，簡化容許差約 0.0016 度；縣市與鄉鎮界維持較細。",
            "行政區界與災害潛勢圖層的來源、日期與授權記在 manifest.layerSources，不在每個多邊形重複。",
            "新北市防空資料若經緯度欄互換，以臺灣範圍檢查後改正，並標記 fixed_swapped。",
            "消防單位欄名雖寫 TWD97，若數值落在經緯度範圍則依經緯度處理。",
            "警察所 TWD97 TM2 先以 EPSG:3826 轉換，若結果不在臺灣範圍再試 EPSG:3825。",
            "座標落在所載縣市界外超過 8 公里的點位移入隔離檔，不改寫原始座標，也不放到地圖上。",
            "淹水潛勢優先使用水利署全國定量情境檔；若該主機無法下載，改用水利署防災資訊網各縣市 SHP 內的 24 小時 350/650 毫米情境圖層。",
            "官方手冊授權待查證：提供原 PDF，搜尋用文字為逐字抽出並標頁碼。",
            "基隆、宜蘭、南投、屏東、臺東防空資料使用已提交的官方快照；南投檔來自南投縣政府警察局公開頁，因 data.gov.tw 下載遭 403。雲林縣與嘉義縣仍未取得。",
            "核安集結點與收容處所座標取自核安會開放資料。緊急應變計畫區村里範圍是依官方公告村里名單套疊村里界產生，並標示公告日期與檢討日期。",
            "急救責任醫院以衛福部 115/4/29 分區名單為準。座標優先用官方縣市門牌位置資料精確比對，且點位落在該醫院所在縣市與鄉鎮市區；比對不唯一的點會隔離。門牌對不到時，可用疾病管制署資料集 161301 的醫事機構代碼，或唯一的官方院區名稱。名稱只對到相近機構時不採用該地址，也不沿用總院座標。沒有座標的醫院仍可搜尋。",
            "避難收容、核安收容與防空避難點，若官方名稱或地址含營區、軍營、指揮部、軍事基地、空軍基地、海軍基地、陸軍基地，建置時隱藏。行政區名與童軍用語先排除。規則在 pipeline/military-shelter-filter.json，可關閉後還原。",
            "活動斷層地質敏感區是選用下載圖層，顯示的是公告範圍，不是斷層線。",
        ],
    }
    manifest_path = OUT / "manifest.json"
    write_json(manifest_path, manifest)
    # Published hosting serves gitignored data from the app assets folder.
    assets = ROOT / "app" / "public" / "__cursor" / "assets"
    if assets.exists():
        shutil.rmtree(assets)
    shutil.copytree(OUT, assets / "data")
    if HANDBOOKS.exists():
        shutil.copytree(HANDBOOKS, assets / "handbooks")
    # rewrite manifest hash list including itself? keep manifest unsigned; app hashes files listed.
    from places import main as build_places
    from supply import main as build_supply

    log("== official stations and landmarks ==")
    build_places()
    log("== official supply, water, and gas ==")
    build_supply()
    from filter_military_shelters import apply_filter

    log("== hide military shelter names ==")
    apply_filter(refresh_backup=True)
    from evac_layers import build_evac_layers

    log("== optional tsunami shelters and nuclear route text ==")
    build_evac_layers()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    log(f"manifest {manifest_path}")
    log(f"total data bytes {manifest['totalDataBytes']}")
    log(json.dumps({
        "shelters": manifest.get("layers", {}).get("shelters", {}).get("count", layers["shelters"]["count"]),
        "airraid": manifest.get("layers", {}).get("airraid", {}).get("count", layers["airraid"]["count"]),
        "aed": layers["aed"]["count"],
        "fire": layers["fire"]["count"],
        "police": layers["police"]["count"],
        "gaps": airraid_gaps,
        "bytes": manifest["totalDataBytes"],
    }, ensure_ascii=False, indent=2))
    required = ["shelters", "aed", "fire", "police"]
    missing = [k for k in required if layers[k]["count"] == 0]
    if missing:
        log("missing required layers: " + ", ".join(missing))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
