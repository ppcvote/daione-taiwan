#!/usr/bin/env python3
"""Fill missing emergency-hospital points from official lists only.

Sources, in order:
1. CDC NS1 hospital list, dataset 161301, matched by institution code.
2. The same CDC list, matched only when the official campus name is unique
   after punctuation is removed.
3. County emergency-hospital lists that name the campus and give an address,
   then an exact official doorplate match.

Parent-hospital coordinates are not reused for a campus. Unofficial lists and
OpenStreetMap are not used. Points must fall inside the named county.
"""

from __future__ import annotations

import csv
import hashlib
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from extra_layers import load_admin_polygons, town_of  # noqa: E402
from geocode_round import doorplate_files, match_county  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
RAW = ROOT / "pipeline" / "raw" / "hospitals-round7"
ASSETS = ROOT / "app" / "public" / "__cursor" / "assets" / "data"
REPORT = ROOT / "docs" / "evaluation" / "hospital-geocode.json"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def core_name(value: str) -> str:
    text = str(value or "").replace("臺", "台").replace(" ", "").replace("　", "")
    for ch in "()（）-－、,，":
        text = text.replace(ch, "")
    return text


def read_csv(path: Path) -> list[dict]:
    return list(csv.DictReader(path.read_text(encoding="utf-8-sig").splitlines()))


def in_county(lon: float, lat: float, county: str, counties) -> bool:
    from shapely.geometry import Point

    if not (118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5):
        return False
    poly = counties.get(county)
    if poly is None:
        return True
    return bool(poly.buffer(0.02).contains(Point(lon, lat)))


def apply_point(rec: dict, lon: float, lat: float, quality: str, note: str) -> None:
    rec["x"] = round(lon, 6)
    rec["y"] = round(lat, 6)
    rec["q"] = quality
    rec["gc"] = note


def refresh_manifest() -> None:
    path = DATA / "hospitals.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    records = payload.get("records") or []
    manifest_path = DATA / "manifest.json"
    if not manifest_path.exists():
        return
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    with_point = sum(1 for rec in records if rec.get("x") is not None)
    if "hospitals" in manifest.get("layers", {}):
        manifest["layers"]["hospitals"]["bytes"] = path.stat().st_size
        manifest["layers"]["hospitals"]["sha256"] = sha256_file(path)
        manifest["layers"]["hospitals"]["count"] = len(records)
    stats = manifest.setdefault("hospitals", {})
    stats["withPoint"] = with_point
    stats["listCount"] = len(records)
    unmatched = []
    for rec in records:
        if rec.get("x") is None and rec.get("q") == "name_match_low_confidence":
            unmatched.append(f"{rec['n']}（名稱只對到相近機構）")
        elif rec.get("x") is None and not rec.get("a"):
            unmatched.append(rec["n"])
    if unmatched:
        stats["unmatchedNames"] = unmatched
    for item in manifest.get("files") or []:
        if item.get("path") == "hospitals.json":
            item["bytes"] = path.stat().st_size
            item["sha256"] = sha256_file(path)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    if ASSETS.exists():
        shutil.copy2(path, ASSETS / "hospitals.json")
        shutil.copy2(manifest_path, ASSETS / "manifest.json")


def main() -> None:
    payload = json.loads((DATA / "hospitals.json").read_text(encoding="utf-8"))
    records = payload["records"]
    before = sum(1 for rec in records if rec.get("x") is not None)
    counties, towns = load_admin_polygons()

    ns1_rows = read_csv(RAW / "ns1hosp.csv")
    ns1_by_code = {row["hospID"]: row for row in ns1_rows if row.get("hospID")}
    ns1_by_name: dict[str, list[dict]] = {}
    for row in ns1_rows:
        ns1_by_name.setdefault(core_name(row.get("hospName") or ""), []).append(row)

    filled = {
        "cdcCode": 0,
        "cdcName": 0,
        "doorplateExact": 0,
    }
    filled_address = []

    for rec in records:
        if rec.get("x") is not None:
            continue
        code = rec.get("pl")
        row = ns1_by_code.get(code) if code else None
        if not row:
            continue
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
        except (KeyError, TypeError, ValueError):
            continue
        city = (row.get("city") or "").replace("台", "臺")
        if city and city != rec.get("c"):
            continue
        if not in_county(lon, lat, rec.get("c") or "", counties):
            continue
        apply_point(
            rec,
            lon,
            lat,
            "official_cdc_coordinate",
            "座標取自衛福部疾病管制署資料集 161301，以醫事機構代碼比對。點位落在醫院所在縣市。",
        )
        filled["cdcCode"] += 1

    for rec in records:
        if rec.get("x") is not None:
            continue
        hits = ns1_by_name.get(core_name(rec.get("n") or "")) or []
        county_hits = [
            row for row in hits
            if (row.get("city") or "").replace("台", "臺") == rec.get("c")
        ]
        if len(county_hits) != 1:
            continue
        row = county_hits[0]
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
        except (KeyError, TypeError, ValueError):
            continue
        if not in_county(lon, lat, rec.get("c") or "", counties):
            continue
        if not rec.get("a") and row.get("hospAddress"):
            rec["a"] = row["hospAddress"]
            rec["t"] = town_of(rec["a"], rec.get("c") or "")
            filled_address.append(rec["n"])
        if not rec.get("pl") and row.get("hospID"):
            rec["pl"] = row["hospID"]
        apply_point(
            rec,
            lon,
            lat,
            "official_cdc_coordinate",
            "座標取自衛福部疾病管制署資料集 161301，以唯一的官方院區名稱比對。點位落在醫院所在縣市。",
        )
        filled["cdcName"] += 1

    county_lists = []
    ntpc = RAW / "ntpc-emergency-hospitals.csv"
    if ntpc.exists():
        county_lists.append(("新北市政府衛生局資料集 125827", read_csv(ntpc), "hosp_name", "hosp_addr", "hosp_id", "tel"))

    pending_doorplate: dict[str, list[dict]] = {}
    for source, rows, name_key, addr_key, code_key, phone_key in county_lists:
        by_name = {}
        for row in rows:
            by_name.setdefault(core_name(row.get(name_key) or ""), []).append(row)
        for rec in records:
            if rec.get("x") is not None:
                continue
            hits = by_name.get(core_name(rec.get("n") or "")) or []
            if len(hits) != 1:
                continue
            row = hits[0]
            address = row.get(addr_key) or ""
            if not address:
                continue
            if not rec.get("a"):
                rec["a"] = address
                rec["t"] = town_of(address, rec.get("c") or "")
                filled_address.append(rec["n"])
                rec["gc"] = f"地址取自{source}，名稱與急救責任醫院名單相同。"
            if not rec.get("ph") and row.get(phone_key):
                rec["ph"] = row[phone_key]
            pending_doorplate.setdefault(rec["c"], []).append(rec)

    doorplate_counties = []
    no_doorplate = []
    for county, rows in pending_doorplate.items():
        files = doorplate_files(county)
        if not files:
            no_doorplate.append(county)
            continue
        match_county(county, rows, files, counties, towns)
        doorplate_counties.append(county)
        for rec in rows:
            if rec.get("q") == "doorplate_exact" and rec.get("x") is not None:
                filled["doorplateExact"] += 1
                rec["gc"] = (
                    "地址取自縣市官方急救責任醫院清冊，並以官方門牌位置資料精確比對。"
                    "點位落在醫院所在縣市與鄉鎮市區。"
                )

    remaining_notes = {
        "醫療財團法人臺灣區煤礦業基金會臺灣礦工醫院": (
            "官方地址是基隆市暖暖區源遠路29號。基隆市官方門牌有29之1、之2、之5，沒有同一門牌29號。"
            "衛福部與健保清冊沒有座標。保留地址供搜尋。"
        ),
        "義大醫療財團法人義大醫院": (
            "地址已由衛福部、健保與高雄市官方清冊核對。這些清冊沒有座標。"
            "高雄市門牌這次無法取得。保留地址供搜尋。"
        ),
        "義大醫療財團法人義大大昌醫院": (
            "地址已由衛福部、健保與高雄市官方清冊核對。這些清冊沒有座標。"
            "高雄市門牌這次無法取得。保留地址供搜尋。"
        ),
    }
    for rec in records:
        if rec.get("x") is None and rec.get("n") in remaining_notes:
            rec["gc"] = remaining_notes[rec["n"]]
        elif rec.get("x") is None and rec.get("q") == "name_match_low_confidence":
            rec["gc"] = "醫院名稱只對到相近的官方機構名稱，未採用該地址或座標，也不沿用總院座標。"

    payload["records"] = records
    payload["count"] = len(records)
    (DATA / "hospitals.json").write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    refresh_manifest()

    quality = {}
    for rec in records:
        quality[rec.get("q") or ""] = quality.get(rec.get("q") or "", 0) + 1
    report = {
        "round": 7,
        "beforeWithPoint": before,
        "afterWithPoint": sum(1 for rec in records if rec.get("x") is not None),
        "records": len(records),
        "filled": filled,
        "filledAddress": filled_address,
        "sources": [
            "衛生福利部疾病管制署資料集 161301 各縣市 NS1 快篩試劑配置醫療院所",
            "衛生福利部資料集 15393 醫療機構與人員基本資料，只用來核對地址，沒有座標",
            "全民健康保險特約醫事機構資料集 168341，只用來核對地址，沒有座標",
            "新北市政府衛生局資料集 125827 新北市急救責任醫院",
            "新北市官方門牌位置資料，用來比對已取得的官方地址",
            "屏東縣、宜蘭縣、臺東縣流感合約院所清冊，用來核對疾病管制署座標",
            "高雄市政府衛生局資料集 43821 與 104720，有地址、這次沒有座標",
            "基隆市門牌位置資料已比對，官方地址沒有對到同一門牌",
        ],
        "notUsed": [
            "沒有醫事機構代碼、也沒有唯一官方院區名稱的院區，不沿用總院座標",
            "非正式醫院座標表與 OpenStreetMap",
            "高雄市門牌這次品質平臺無法轉成 CSV，原始主機連線失敗",
        ],
        "doorplateCounties": doorplate_counties,
        "noDoorplateFile": no_doorplate,
        "quality": quality,
        "unmapped": [
            {
                "name": rec["n"],
                "county": rec["c"],
                "address": rec.get("a") or "",
                "quality": rec.get("q"),
                "note": rec.get("gc"),
            }
            for rec in records
            if rec.get("x") is None
        ],
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "beforeWithPoint": report["beforeWithPoint"],
        "afterWithPoint": report["afterWithPoint"],
        "filled": filled,
        "unmapped": len(report["unmapped"]),
        "quality": quality,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
