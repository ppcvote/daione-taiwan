#!/usr/bin/env python3
"""Geocode emergency hospitals that still lack a map point.

Order:
1. Fill a missing address only when an official list names that exact hospital.
2. Match the official address to county doorplate open data already downloaded.
3. Use Nominatim only when no official doorplate file is available, at most one
   request per second, and mark the point approximate.

Yilan doorplates are a paid, non-redistributable product and are not downloaded.
"""

from __future__ import annotations

import csv
import io
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from extra_layers import (  # noqa: E402
    DOORPLATE_DATASETS,
    base_number,
    door_columns,
    iter_table,
    load_admin_polygons,
    match_address,
    norm_text,
    project_doorplate,
    town_of,
)

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
RAW = ROOT / "pipeline" / "raw"
DOOR = RAW / "doorplates"
REPORT = ROOT / "docs" / "evaluation" / "hospital-geocode.json"

NOMINATIM = "https://nominatim.openstreetmap.org/search"
UA = "offline-prep-pipeline/1.0 (hospital last-resort geocode; public official addresses only)"


def core_name(value: str) -> str:
    text = norm_text(value)
    for ch in "()（）-－、,， ":
        text = text.replace(ch, "")
    return text


def haversine_m(lon1, lat1, lon2, lat2) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def load_official_addresses() -> dict[str, dict]:
    """Exact official names only. A campus name is not filled from a parent hospital."""
    found: dict[str, list[dict]] = {}

    def add(name: str, address: str, phone: str, source: str) -> None:
        key = core_name(name)
        if not key or not address:
            return
        found.setdefault(key, []).append({"address": address, "phone": phone or "", "source": source})

    taipei = RAW / "taipei-hospitals.csv"
    if taipei.exists():
        text = taipei.read_bytes().decode("cp950")
        for row in csv.DictReader(io.StringIO(text)):
            add(row.get("醫院名稱") or "", row.get("地址") or "", row.get("連絡電話") or "", "臺北市政府衛生局醫院清單")
    for name in ("nhi-medical-center.csv", "nhi-regional.csv", "nhi-district.csv"):
        path = RAW / name
        if not path.exists():
            continue
        for row in csv.DictReader(io.StringIO(path.read_text(encoding="utf-8-sig"))):
            add(row.get("醫事機構名稱") or "", row.get("地址") or "", row.get("電話") or "", "全民健康保險特約醫事機構")
    unique = {}
    for key, rows in found.items():
        addresses = {match_address(row["address"]) for row in rows}
        if len(addresses) == 1:
            unique[key] = rows[0]
    return unique


def doorplate_files(county: str) -> list[Path]:
    files = []
    nid = DOORPLATE_DATASETS.get(county)
    if nid:
        files.extend(sorted(DOOR.glob(f"current-{nid}-*.csv")))
        files.extend(sorted(DOOR.glob(f"current-{nid}-*.json")))
    if county == "基隆市":
        keelung = DOOR / "keelung-11512.csv"
        if keelung.exists():
            files.append(keelung)
    usable = []
    for path in files:
        if path.exists() and path.stat().st_size > 1000 and not path.name.endswith(".part"):
            usable.append(path)
    return usable


def address_fragments(address: str) -> list[str]:
    text = match_address(address)
    text = re.sub(r"\([^)]*\)", " ", text)
    text = text.replace("及", "、")

    def expand_dots(match: re.Match) -> str:
        return "、".join(num + "號" for num in match.group(1).split(".") if num)

    text = re.sub(r"(\d+(?:\.\d+)+)號", expand_dots, text)
    parts = [part.strip(" ，,;；") for part in re.split(r"[、，,；;]", text) if part.strip(" ，,;；")]
    fragments = []
    road = ""
    for part in parts:
        if "號" in part:
            head = part[: part.index("號") + 1]
        else:
            head = re.split(r"地下|地上", part)[0]
        head = head.strip()
        named = road_name(head)
        if named:
            road = named
            section = re.search(re.escape(named) + r"\d+段", head)
            if section:
                road = section.group(0)
        elif road and re.search(r"\d", head):
            head = road + head
        if "號" not in head and re.search(r"\d", head):
            head += "號"
        if len(head) >= 3:
            fragments.append(head)
    seen = set()
    ordered = []
    for item in fragments:
        if item not in seen:
            seen.add(item)
            ordered.append(item)
    return ordered


def cluster(points: list[tuple[float, float, str]]) -> list[list]:
    groups = []
    for lon, lat, street in points:
        placed = False
        for group in groups:
            if haversine_m(group[0], group[1], lon, lat) <= 40:
                group[2] += 1
                placed = True
                break
        if not placed:
            groups.append([lon, lat, 1, street])
    return groups


def village_name(fragment: str, county: str = "", town: str = "") -> str:
    text = fragment
    for prefix in (match_address(county), match_address(town)):
        if prefix and text.startswith(prefix):
            text = text[len(prefix):]
    match = re.match(r"([\u4e00-\u9fff]+?[村里])", text)
    return match.group(1) if match else ""


def road_name(fragment: str) -> str:
    text = fragment
    cut = max(text.rfind(ch) for ch in "縣市鄉鎮區")
    if cut >= 0:
        text = text[cut + 1:]
    text = re.sub(r"^[\u4e00-\u9fff]+[村里]", "", text)
    match = re.match(r"([\u4e00-\u9fff]+(?:大道|路|街))", text)
    return match.group(1) if match else ""


def road_tokens(fragments: list[str]) -> set[str]:
    return {name for name in (road_name(frag) for frag in fragments) if name}


def match_county(county: str, records: list[dict], files: list[Path], counties, towns) -> None:
    wanted = []
    roads = set()
    for rec in records:
        frags = address_fragments(rec.get("a") or "")
        town = town_of(rec.get("a") or "", county)
        wanted.append((rec, frags, town))
        roads |= road_tokens(frags)
    villages = set()
    for _rec, frags, town in wanted:
        for frag in frags:
            name = village_name(frag, county, town)
            if name:
                villages.add(name)
    hits: dict[str, list] = {rec["id"]: [] for rec in records}
    county_poly = counties.get(county)
    from shapely.geometry import Point

    for path in files:
        rows = iter_table(path)
        try:
            header = next(rows)
        except StopIteration:
            continue
        cols = door_columns(header)
        has_point = (("x" in cols and "y" in cols) or ("lon" in cols and "lat" in cols))
        has_address = "address" in cols or ("road" in cols and "number" in cols)
        if not has_point or not has_address:
            print(f"  skip schema {path.name}: {header[:8]}", flush=True)
            continue
        kept = 0
        for row in rows:
            if len(row) <= max(cols.values()):
                continue
            road = row[cols["road"]] if "road" in cols else ""
            road_norm = match_address(road)
            village = match_address(row[cols["village"]]) if "village" in cols else ""
            if roads and road_norm and not any(token in road_norm or road_norm in token for token in roads):
                if "address" not in cols:
                    continue
            if not roads and villages and village and village not in villages and "address" not in cols:
                continue
            area = row[cols["area"]] if "area" in cols else ""
            lane = row[cols["lane"]] if "lane" in cols else ""
            alley = row[cols["alley"]] if "alley" in cols else ""
            number = base_number(row[cols["number"]]) if "number" in cols else ""
            streets = []
            if "address" in cols and not road:
                street = match_address(row[cols["address"]])
                number = base_number(street)
                streets.append(street)
                if village and street and not street.startswith(village):
                    streets.append(village + street)
            else:
                street = match_address(f"{road}{area}{lane}{alley}{number}")
                streets.append(street)
                if village and number:
                    streets.append(match_address(f"{village}{number}"))
                    if area:
                        streets.append(match_address(f"{village}{area}{number}"))
            streets = [item for item in streets if len(item) >= 3]
            if not streets:
                continue
            street = streets[0]
            candidates = []
            for rec, frags, want_town in wanted:
                for index, frag in enumerate(frags):
                    named = village_name(frag, county, want_town)
                    if named and village and named != village:
                        continue
                    if not any(item in frag or frag.endswith(item) for item in streets):
                        continue
                    if number and number[:-1] and re.search(re.escape(number[:-1]) + r"\d", frag):
                        continue
                    candidates.append((rec, want_town, index, frag))
                    break
            if not candidates:
                continue
            try:
                if "lon" in cols and "lat" in cols and row[cols["lon"]] and row[cols["lat"]]:
                    point = project_doorplate(float(row[cols["lon"]]), float(row[cols["lat"]]), county, county_poly)
                else:
                    point = project_doorplate(float(row[cols["x"]]), float(row[cols["y"]]), county, county_poly)
            except ValueError:
                continue
            if not point:
                continue
            kept += 1
            for rec, want_town, index, frag in candidates:
                town_poly = towns.get((county, want_town)) if want_town else None
                if town_poly is not None and not town_poly.buffer(0.003).contains(Point(point[0], point[1])):
                    continue
                hits[rec["id"]].append((point[0], point[1], street, frag, index))
        print(f"  scanned {path.name}, kept candidate rows {kept}", flush=True)

    for rec, frags, _town in wanted:
        found = hits.get(rec["id"]) or []
        if not found:
            rec["q"] = rec.get("q") or "no_official_coordinate"
            rec["gc"] = "地址未能與官方門牌位置資料比對，保留地址供搜尋。"
            continue
        primary = [item for item in found if item[4] == 0]
        pool = primary or found
        groups = cluster([(lon, lat, street) for lon, lat, street, _frag, _index in pool])
        if len(groups) != 1:
            rec["x"] = None
            rec["y"] = None
            rec["q"] = "geocode_ambiguous"
            rec["gc"] = "同一地址比對到距離過遠的多個官方門牌點，未標在地圖上。"
            continue
        rec["x"] = round(groups[0][0], 6)
        rec["y"] = round(groups[0][1], 6)
        multi = len(frags) > 1 or rec.get("q") == "geocode_ambiguous"
        if multi:
            rec["q"] = "doorplate_primary"
            rec["gc"] = (
                f"以官方門牌位置資料比對地址所列的第一個門牌：{groups[0][3]}。"
                "同一醫院列出的其他門牌沒有另標一點。"
            )
        else:
            rec["q"] = "doorplate_exact"
            rec["gc"] = f"以官方門牌位置資料精確比對：{groups[0][3]}。點位落在醫院所在縣市與鄉鎮市區。"


def nominatim_lookup(query: str) -> list[dict]:
    params = urllib.parse.urlencode({
        "q": query,
        "format": "jsonv2",
        "addressdetails": 1,
        "countrycodes": "tw",
        "limit": 3,
    })
    req = urllib.request.Request(f"{NOMINATIM}?{params}", headers={"User-Agent": UA, "Accept-Language": "zh-TW"})
    last_error = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as err:
            last_error = err
            time.sleep(2 + attempt * 2)
    raise last_error


def address_keys(address: str) -> tuple[str, str]:
    frags = address_fragments(address)
    frag = frags[0] if frags else match_address(address)
    road = road_name(frag)
    number = ""
    match = re.search(r"(\d+(?:之\d+)?)號", frag)
    if match:
        number = match.group(1)
    village = ""
    if not road:
        cut = max(frag.rfind(ch) for ch in "鄉鎮區市縣")
        rest = frag[cut + 1:] if cut >= 0 else frag
        match_village = re.match(r"([\u4e00-\u9fff]+?[村里])", rest)
        village = match_village.group(1) if match_village else ""
    return road or village, number


def nominatim_fill(records: list[dict], counties) -> int:
    from shapely.geometry import Point

    filled = 0
    last = 0.0
    for rec in records:
        if rec.get("x") is not None:
            continue
        address = rec.get("a") or ""
        if not address:
            continue
        wait = 1.1 - (time.time() - last)
        if wait > 0:
            time.sleep(wait)
        county = rec.get("c") or ""
        town = town_of(address, county)
        road, number = address_keys(address)
        queries = [f"{rec.get('n') or ''} {county}".strip(), f"{road}{number} {town} {county}".strip()]
        results = []
        failed = ""
        for query in queries:
            if not query:
                continue
            wait = 1.1 - (time.time() - last)
            if wait > 0:
                time.sleep(wait)
            try:
                results = nominatim_lookup(query)
            except Exception as err:
                failed = str(err)
                results = []
            last = time.time()
            if results:
                break
        if failed and not results:
            rec["gc"] = f"官方門牌這次無法下載，OpenStreetMap 查詢失敗：{failed}。保留地址供搜尋。"
            continue
        poly = counties.get(county)
        accepted = []
        for item in results:
            try:
                lon, lat = float(item["lon"]), float(item["lat"])
            except (KeyError, TypeError, ValueError):
                continue
            label = (item.get("display_name") or "") + json.dumps(item.get("address") or {}, ensure_ascii=False)
            label_norm = match_address(label)
            if county and county.replace("臺", "台") not in label.replace("臺", "台"):
                continue
            if road and match_address(road) not in label_norm:
                continue
            if number and number not in label_norm:
                continue
            if poly is not None and not poly.buffer(0.02).contains(Point(lon, lat)):
                continue
            accepted.append((lon, lat, item.get("display_name") or ""))
        if not accepted:
            rec["q"] = "no_official_coordinate"
            rec["gc"] = "官方門牌資料這次無法取得，OpenStreetMap 也沒有落在該縣市的結果。保留地址供搜尋。"
            continue
        if len(accepted) > 1 and haversine_m(accepted[0][0], accepted[0][1], accepted[1][0], accepted[1][1]) > 300:
            rec["q"] = "no_official_coordinate"
            rec["gc"] = "OpenStreetMap 對這個地址給出距離過遠的多個結果，未採用。保留地址供搜尋。"
            continue
        lon, lat, label = accepted[0]
        rec["x"] = round(lon, 6)
        rec["y"] = round(lat, 6)
        rec["q"] = "approximate_osm"
        rec["gc"] = (
            "約略位置，不是官方門牌座標。官方門牌這次無法下載或這個縣市沒有可公開重製的門牌檔，"
            f"所以用 OpenStreetMap 查詢官方地址。查詢結果：{label}。"
        )
        filled += 1
        print(f"  osm {rec['n']} {rec['x']},{rec['y']}", flush=True)
    return filled


def main() -> None:
    payload = json.loads((DATA / "hospitals.json").read_text(encoding="utf-8"))
    records = payload["records"]
    before = sum(1 for rec in records if rec.get("x") is not None)
    official = load_official_addresses()
    filled_address = []
    for rec in records:
        if rec.get("a"):
            continue
        hit = official.get(core_name(rec.get("n") or ""))
        if not hit:
            continue
        rec["a"] = hit["address"]
        if hit.get("phone") and not rec.get("ph"):
            rec["ph"] = hit["phone"]
        rec["t"] = town_of(rec["a"], rec.get("c") or "")
        rec["gc"] = f"地址取自{hit['source']}，名稱與急救責任醫院名單相同。"
        filled_address.append(rec["n"])

    counties, towns = load_admin_polygons()
    by_county: dict[str, list[dict]] = {}
    for rec in records:
        if rec.get("x") is None and rec.get("a"):
            by_county.setdefault(rec["c"], []).append(rec)

    doorplate_counties = []
    missing_files = []
    for county, rows in by_county.items():
        files = doorplate_files(county)
        if not files:
            missing_files.append(county)
            print(f"{county}: no doorplate file, {len(rows)} hospitals wait for last resort", flush=True)
            continue
        print(f"{county}: doorplate match {len(rows)} hospitals from {len(files)} file(s)", flush=True)
        match_county(county, rows, files, counties, towns)
        doorplate_counties.append(county)

    nominatim = "--nominatim" in sys.argv
    osm_filled = 0
    if nominatim:
        pending = [rec for rec in records if rec.get("x") is None and rec.get("a") and rec.get("c") in missing_files]
        print(f"nominatim last resort for {len(pending)} hospitals", flush=True)
        osm_filled = nominatim_fill(pending, counties)

    payload["records"] = records
    payload["count"] = len(records)
    (DATA / "hospitals.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    quality = {}
    for rec in records:
        quality[rec.get("q") or ""] = quality.get(rec.get("q") or "", 0) + 1
    report = {
        "beforeWithPoint": before,
        "afterWithPoint": sum(1 for rec in records if rec.get("x") is not None),
        "records": len(records),
        "filledAddress": filled_address,
        "doorplateCounties": doorplate_counties,
        "noDoorplateFile": missing_files,
        "nominatim": nominatim,
        "osmFilled": osm_filled,
        "quality": quality,
        "unmapped": [
            {"name": rec["n"], "county": rec["c"], "address": rec.get("a") or "", "quality": rec.get("q"), "note": rec.get("gc")}
            for rec in records if rec.get("x") is None
        ],
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("beforeWithPoint", "afterWithPoint", "quality", "noDoorplateFile", "osmFilled")}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
