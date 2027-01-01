#!/usr/bin/env python3
"""Add official station and landmark points used by unambiguous search aliases.

Sources:
- 臺鐵車站基本資料集, data.gov.tw/dataset/33425
- 高鐵車站資料, data.gov.tw/dataset/96938
- 景點 - 觀光資訊資料庫, data.gov.tw/dataset/7777 (國立中正紀念堂 only)

Coordinates are copied from those official files. Missing coordinates stay
searchable and are not placed on the map.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import shutil
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw" / "places"
OUT = ROOT / "app" / "public" / "data"
ASSETS = ROOT / "app" / "public" / "__cursor" / "assets" / "data"
TAIPEI = timezone(timedelta(hours=8))
LICENSE = "政府資料開放授權條款－第1版"
UA = "Mozilla/5.0 (compatible; offline-prep-pipeline/1.0; +https://data.gov.tw/)"

TRA_URL = "https://ods.railway.gov.tw/tra-ods-web/ods/download/dataResource/0518b833e8964d53bfea3f7691aea0ee"
HSR_URL = "https://www.rb.gov.tw/public/files/artsinfo/1548663003-0.csv"
TOURISM_URL = "https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Attraction-json.zip"

COUNTIES = [
    "臺北市", "新北市", "桃園市", "臺中市", "臺南市", "高雄市", "基隆市", "新竹市", "新竹縣",
    "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣",
    "臺東縣", "澎湖縣", "金門縣", "連江縣",
]


def looks_blocked(data: bytes) -> bool:
    head = data[:200].lstrip().lower()
    return head.startswith(b"<html") or b"incapsula" in head or b"robots" in head and head.startswith(b"<")


def fetch(url: str, dest: Path) -> bytes:
    RAW.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0 and not looks_blocked(dest.read_bytes()):
        return dest.read_bytes()
    req = Request(url, headers={"User-Agent": UA})
    with urlopen(req, timeout=60) as res:
        data = res.read()
    if looks_blocked(data):
        raise RuntimeError("官方下載被阻擋，未使用非官方鏡像：" + url)
    dest.write_bytes(data)
    return data


def county_of(address: str) -> str:
    text = (address or "").replace("台", "臺")
    for county in COUNTIES:
        if text.startswith(county):
            return county
    # Official HSR addresses sometimes omit 市/縣, e.g. 台北市 already handled; 苗栗縣後龍鎮 is complete.
    return ""


def in_taiwan(lon: float, lat: float) -> bool:
    return 118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5


def compact(rec: dict) -> dict:
    out = {
        "id": rec["id"],
        "n": rec["name"],
        "a": rec.get("address") or "",
        "c": rec.get("county") or "",
        "s": rec["sourceId"],
        "q": rec.get("coordQuality") or "ok",
    }
    if rec.get("lon") is not None and rec.get("lat") is not None:
        out["x"] = rec["lon"]
        out["y"] = rec["lat"]
    if rec.get("phone"):
        out["ph"] = rec["phone"]
    if rec.get("alias"):
        out["al"] = rec["alias"]
    return out


def build_tra(retrieved: str) -> tuple[list[dict], dict]:
    raw = fetch(TRA_URL, RAW / "tra-stations.json")
    rows = json.loads(raw.decode("utf-8"))
    records = []
    for row in rows:
        name = (row.get("stationName") or "").strip()
        if not name:
            continue
        address = (row.get("stationAddrTw") or "").strip()
        lon = lat = None
        quality = "missing"
        parts = str(row.get("gps") or "").split()
        if len(parts) == 2:
            lat_v, lon_v = float(parts[0]), float(parts[1])
            if in_taiwan(lon_v, lat_v):
                lat, lon = lat_v, lon_v
                quality = "ok"
            else:
                quality = "out_of_range"
        records.append({
            "id": "tra-" + str(row.get("stationCode") or name),
            "name": name,
            "address": address,
            "county": county_of(address),
            "lon": lon,
            "lat": lat,
            "phone": (row.get("stationTel") or "").strip(),
            "coordQuality": quality,
            "alias": f"臺鐵 {name} {row.get('stationEName') or ''}".strip(),
            "sourceId": "tra-33425",
        })
    source = {
        "agency": "國營臺灣鐵路股份有限公司",
        "datasetId": "33425",
        "title": "臺鐵車站基本資料集",
        "url": "https://data.gov.tw/dataset/33425",
        "download": TRA_URL,
        "retrievedAt": retrieved,
        "license": LICENSE,
        "note": "站名維持官方 stationName。搜尋另以「車站」與「臺鐵」作為別名。座標取自官方 gps 欄，格式為緯度 經度。",
    }
    return records, source


def build_hsr(retrieved: str) -> tuple[list[dict], dict]:
    raw = fetch(HSR_URL, RAW / "hsr-stations.csv")
    text = raw.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))
    header = rows[0][1:]
    by_item = {row[0].strip(): row[1:] for row in rows[1:] if row}
    coords = by_item.get("經緯座標") or []
    addresses = by_item.get("車站地址") or []
    records = []
    for index, name in enumerate(header):
        name = name.strip()
        address = (addresses[index] if index < len(addresses) else "").strip()
        coord = (coords[index] if index < len(coords) else "").strip()
        lon = lat = None
        quality = "missing"
        if coord:
            lat_s, lon_s = [part.strip() for part in coord.split(",", 1)]
            lat_v, lon_v = float(lat_s), float(lon_s)
            if in_taiwan(lon_v, lat_v):
                lat, lon = lat_v, lon_v
                quality = "ok"
            else:
                quality = "out_of_range"
        records.append({
            "id": "hsr-" + name,
            "name": name,
            "address": address,
            "county": county_of(address),
            "lon": lon,
            "lat": lat,
            "coordQuality": quality,
            "alias": "高鐵",
            "sourceId": "hsr-96938",
        })
    source = {
        "agency": "交通部鐵道局",
        "datasetId": "96938",
        "title": "高鐵車站資料",
        "url": "https://data.gov.tw/dataset/96938",
        "download": HSR_URL,
        "retrievedAt": retrieved,
        "license": LICENSE,
        "note": "官方檔未列座標的車站保留地址供搜尋，不補點。",
    }
    return records, source


def build_landmark(retrieved: str) -> tuple[list[dict], dict]:
    raw = fetch(TOURISM_URL, RAW / "attraction-json.zip")
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        payload = json.loads(zf.read("AttractionList.json").decode("utf-8-sig"))
    hits = [rec for rec in payload.get("Attractions") or [] if rec.get("AttractionName") == "國立中正紀念堂"]
    records = []
    for rec in hits:
        lat = rec.get("PositionLat")
        lon = rec.get("PositionLon")
        address = rec.get("PostalAddress") or {}
        county = (address.get("City") or "").replace("台", "臺")
        town = address.get("Town") or ""
        street = address.get("StreetAddress") or ""
        quality = "ok" if lon is not None and lat is not None and in_taiwan(float(lon), float(lat)) else "missing"
        records.append({
            "id": rec.get("AttractionID") or "landmark-cksmh",
            "name": rec.get("AttractionName"),
            "address": "".join(part for part in (county, town, street) if part),
            "county": county,
            "lon": float(lon) if quality == "ok" else None,
            "lat": float(lat) if quality == "ok" else None,
            "coordQuality": quality,
            "alias": "中正紀念堂",
            "sourceId": "tourism-7777",
        })
    source = {
        "agency": "交通部觀光署",
        "datasetId": "7777",
        "title": "景點 - 觀光資訊資料庫",
        "url": "https://data.gov.tw/dataset/7777",
        "download": TOURISM_URL,
        "retrievedAt": retrieved,
        "license": LICENSE,
        "note": "本庫只收錄名稱完全相符的國立中正紀念堂。座標取自該資料集 PositionLat、PositionLon。資料集說明座標以 Google 地圖為主。",
    }
    return records, source


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    return digest.hexdigest()


def write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def refresh_manifest(retrieved: str, stations: list[dict], landmarks: list[dict], sources_extra: dict) -> dict:
    sources_path = OUT / "sources.json"
    sources = json.loads(sources_path.read_text(encoding="utf-8"))
    sources.update(sources_extra)
    write_json(sources_path, sources)

    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["version"] = datetime.now(TAIPEI).strftime("%Y.%m.%d") + "-7"
    manifest["generatedAt"] = datetime.now(TAIPEI).isoformat(timespec="seconds")
    manifest["layers"]["stations"] = {
        "file": "stations.json",
        "count": len(stations),
        "quarantined": 0,
        "withPoint": sum(1 for rec in stations if rec.get("lon") is not None),
        "withoutPoint": sum(1 for rec in stations if rec.get("lon") is None),
    }
    manifest["layers"]["landmarks"] = {
        "file": "landmarks.json",
        "count": len(landmarks),
        "quarantined": 0,
    }
    manifest["layerSources"]["stations"] = {
        "agency": "國營臺灣鐵路股份有限公司；交通部鐵道局",
        "datasetId": "33425、96938",
        "retrievedAt": retrieved,
        "license": LICENSE,
    }
    manifest["layerSources"]["landmarks"] = {
        "agency": "交通部觀光署",
        "datasetId": "7777",
        "retrievedAt": retrieved,
        "license": LICENSE,
        "note": "只收錄國立中正紀念堂。",
    }
    note = "臺鐵與高鐵車站座標取自官方開放資料。高鐵資料未列座標的車站只供搜尋。中正紀念堂座標取自觀光署景點資料集。"
    if note not in manifest.get("notes", []):
        manifest.setdefault("notes", []).append(note)

    files = []
    optional_names = set(manifest.get("optionalFiles") or ["fault-zones.geojson", "gas.json", "flood-24h650.geojson", "tsunami-shelters.json", "nuclear-routes.json"])
    for path in sorted(OUT.glob("*")):
        if path.is_file() and path.name != "manifest.json":
            files.append({
                "path": path.name,
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
                "optional": path.name in optional_names,
            })
    manifest["files"] = files
    manifest["totalDataBytes"] = sum(item["bytes"] for item in files if not item.get("optional"))
    manifest["optionalDataBytes"] = sum(item["bytes"] for item in files if item.get("optional"))
    # layer byte fields for the new files
    for key, filename in (("stations", "stations.json"), ("landmarks", "landmarks.json")):
        path = OUT / filename
        manifest["layers"][key]["bytes"] = path.stat().st_size
        manifest["layers"][key]["sha256"] = sha256_file(path)
    write_json(manifest_path, manifest)
    return manifest


def main() -> None:
    retrieved = datetime.now(TAIPEI).strftime("%Y-%m-%d")
    tra, tra_src = build_tra(retrieved)
    hsr, hsr_src = build_hsr(retrieved)
    landmarks, land_src = build_landmark(retrieved)
    stations = tra + hsr
    write_json(OUT / "stations.json", {
        "layer": "stations",
        "crs": "EPSG:4326",
        "count": len(stations),
        "records": [compact(rec) for rec in stations],
    })
    write_json(OUT / "landmarks.json", {
        "layer": "landmarks",
        "crs": "EPSG:4326",
        "count": len(landmarks),
        "records": [compact(rec) for rec in landmarks],
    })
    manifest = refresh_manifest(retrieved, stations, landmarks, {
        "tra-33425": tra_src,
        "hsr-96938": hsr_src,
        "tourism-7777": land_src,
    })
    if ASSETS.exists():
        shutil.copytree(OUT, ASSETS, dirs_exist_ok=True)
    from packs import build_packs
    build_packs()
    print(json.dumps({
        "stations": len(stations),
        "stationsWithPoint": sum(1 for rec in stations if rec.get("lon") is not None),
        "landmarks": len(landmarks),
        "version": manifest["version"],
        "totalDataBytes": manifest["totalDataBytes"],
        "optionalDataBytes": manifest["optionalDataBytes"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
