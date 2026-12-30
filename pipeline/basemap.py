#!/usr/bin/env python3
"""Slice the official NLSC Taiwan e-Map MBTiles into a light offline basemap.

Source file (OGDL v1, dataset 33384):
    https://maps.nlsc.gov.tw/download/TaiwanEMap6.mbtiles

This does not use NLSC WMTS. Zooms above 13 are dropped. A nationwide
overview covers z7-z10; each county pack covers z11-z13.
"""

from __future__ import annotations

import hashlib
import json
import math
import sqlite3
from pathlib import Path

from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import write

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw"
OUT = ROOT / "app" / "public" / "data" / "basemap"
COUNTY_GEOJSON = ROOT / "app" / "public" / "data" / "boundary-county.geojson"
MBTILES = RAW / "taiwan-emap6.mbtiles"

OVERVIEW_ZOOMS = range(7, 11)
COUNTY_ZOOMS = range(11, 14)

SLUGS = {
    "連江縣": "lienchiang",
    "宜蘭縣": "yilan",
    "彰化縣": "changhua",
    "南投縣": "nantou",
    "雲林縣": "yunlin",
    "基隆市": "keelung",
    "臺北市": "taipei",
    "新北市": "newtaipei",
    "臺中市": "taichung",
    "臺南市": "tainan",
    "桃園市": "taoyuan",
    "苗栗縣": "miaoli",
    "嘉義市": "chiayi-city",
    "嘉義縣": "chiayi-county",
    "金門縣": "kinmen",
    "高雄市": "kaohsiung",
    "臺東縣": "taitung",
    "花蓮縣": "hualien",
    "澎湖縣": "penghu",
    "新竹市": "hsinchu-city",
    "新竹縣": "hsinchu-county",
    "屏東縣": "pingtung",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def lonlat_to_tile(lon: float, lat: float, zoom: int) -> tuple[int, int]:
    lat = max(min(lat, 85.05112878), -85.05112878)
    n = 1 << zoom
    x = int((lon + 180.0) / 360.0 * n)
    lat_rad = math.radians(lat)
    y = int((1.0 - math.log(math.tan(lat_rad) + 1.0 / math.cos(lat_rad)) / math.pi) / 2.0 * n)
    x = min(max(x, 0), n - 1)
    y = min(max(y, 0), n - 1)
    return x, y


def walk_coords(node, out):
    if isinstance(node, (list, tuple)) and node and isinstance(node[0], (int, float)):
        out.append(node)
    elif isinstance(node, (list, tuple)):
        for child in node:
            walk_coords(child, out)


def feature_bbox(geom: dict) -> tuple[float, float, float, float]:
    coords = []
    walk_coords(geom.get("coordinates"), coords)
    lons = [c[0] for c in coords]
    lats = [c[1] for c in coords]
    return min(lons), min(lats), max(lons), max(lats)


def tile_range(bbox, zoom: int, pad: int = 1) -> tuple[int, int, int, int]:
    min_lon, min_lat, max_lon, max_lat = bbox
    x0, y1 = lonlat_to_tile(min_lon, min_lat, zoom)
    x1, y0 = lonlat_to_tile(max_lon, max_lat, zoom)
    n = 1 << zoom
    return (
        max(0, min(x0, x1) - pad),
        max(0, min(y0, y1) - pad),
        min(n - 1, max(x0, x1) + pad),
        min(n - 1, max(y0, y1) + pad),
    )


def write_pmtiles(path: Path, tiles: list[tuple[int, int, int, bytes]], bounds, center) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tiles = sorted(tiles, key=lambda t: zxy_to_tileid(t[0], t[1], t[2]))
    min_lon, min_lat, max_lon, max_lat = bounds
    with write(str(path)) as writer:
        for z, x, y, data in tiles:
            writer.write_tile(zxy_to_tileid(z, x, y), data)
        zooms = [t[0] for t in tiles]
        writer.finalize(
            {
                "tile_type": TileType.JPEG,
                "tile_compression": Compression.NONE,
                "min_lon_e7": int(min_lon * 1e7),
                "min_lat_e7": int(min_lat * 1e7),
                "max_lon_e7": int(max_lon * 1e7),
                "max_lat_e7": int(max_lat * 1e7),
                "center_lon_e7": int(center[0] * 1e7),
                "center_lat_e7": int(center[1] * 1e7),
                "center_zoom": center[2],
                "min_zoom": min(zooms) if zooms else 0,
                "max_zoom": max(zooms) if zooms else 0,
            },
            {
                "name": path.stem,
                "attribution": "內政部國土測繪中心 臺灣通用電子地圖",
                "format": "jpg",
            },
        )


def load_tiles(con: sqlite3.Connection, zooms, bbox=None) -> list[tuple[int, int, int, bytes]]:
    out = []
    for z in zooms:
        if bbox:
            x0, y0, x1, y1 = tile_range(bbox, z)
        for zoom, col, tms_row, data in con.execute(
            "SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles WHERE zoom_level = ?",
            (z,),
        ):
            y = (1 << zoom) - 1 - tms_row
            if bbox and not (x0 <= col <= x1 and y0 <= y <= y1):
                continue
            out.append((zoom, col, y, data))
    return out


def existing_basemap() -> dict | None:
    manifest_path = ROOT / "app" / "public" / "data" / "manifest.json"
    overview = OUT / "overview.pmtiles"
    if not manifest_path.exists() or not overview.exists():
        return None
    try:
        previous = json.loads(manifest_path.read_text(encoding="utf-8")).get("basemap")
    except json.JSONDecodeError:
        return None
    if not previous or not previous.get("counties"):
        return None
    if MBTILES.exists() and overview.stat().st_mtime < MBTILES.stat().st_mtime:
        return None
    for entry in previous["counties"]:
        path = ROOT / "app" / "public" / "data" / entry["path"]
        if not path.exists() or sha256_file(path) != entry.get("sha256"):
            return None
    if sha256_file(overview) != (previous.get("overview") or {}).get("sha256"):
        return None
    print("basemap unchanged; reusing sliced PMTiles", flush=True)
    return previous


def build_basemap() -> dict | None:
    if not MBTILES.exists():
        print("basemap skipped: MBTiles not downloaded", flush=True)
        return None
    if not COUNTY_GEOJSON.exists():
        print("basemap skipped: county boundaries missing", flush=True)
        return None
    reused = existing_basemap()
    if reused:
        return reused

    OUT.mkdir(parents=True, exist_ok=True)
    counties = json.loads(COUNTY_GEOJSON.read_text(encoding="utf-8"))
    con = sqlite3.connect(f"file:{MBTILES}?mode=ro", uri=True)

    print("slicing overview z7-z10", flush=True)
    overview_tiles = load_tiles(con, OVERVIEW_ZOOMS)
    overview_path = OUT / "overview.pmtiles"
    write_pmtiles(overview_path, overview_tiles, (118.0, 21.7, 122.2, 26.4), (120.96, 23.7, 8))
    print(f"  overview {len(overview_tiles)} tiles, {overview_path.stat().st_size} bytes", flush=True)

    county_entries = []
    for feat in counties.get("features") or []:
        name = (feat.get("properties") or {}).get("COUNTYNAME")
        slug = SLUGS.get(name)
        if not name or not slug:
            print(f"  skip unknown county {name}", flush=True)
            continue
        bbox = feature_bbox(feat["geometry"])
        tiles = load_tiles(con, COUNTY_ZOOMS, bbox)
        path = OUT / f"{slug}.pmtiles"
        cx = (bbox[0] + bbox[2]) / 2
        cy = (bbox[1] + bbox[3]) / 2
        write_pmtiles(path, tiles, bbox, (cx, cy, 12))
        entry = {
            "county": name,
            "slug": slug,
            "path": f"basemap/{slug}.pmtiles",
            "bytes": path.stat().st_size,
            "sha256": sha256_file(path),
            "tiles": len(tiles),
            "minzoom": 11,
            "maxzoom": 13,
        }
        county_entries.append(entry)
        print(f"  {name} {entry['tiles']} tiles, {entry['bytes']} bytes", flush=True)

    con.close()
    county_entries.sort(key=lambda e: e["county"])
    return {
        "agency": "內政部國土測繪中心",
        "datasetId": "33384",
        "title": "臺灣通用電子地圖",
        "sourceUrl": "https://maps.nlsc.gov.tw/download/TaiwanEMap6.mbtiles",
        "license": "政府資料開放授權條款－第1版",
        "note": "由官方 MBTiles 依縣市裁切，僅保留 z7–z13。未使用國土測繪中心 WMTS。",
        "overview": {
            "path": "basemap/overview.pmtiles",
            "bytes": overview_path.stat().st_size,
            "sha256": sha256_file(overview_path),
            "tiles": len(overview_tiles),
            "minzoom": 7,
            "maxzoom": 10,
        },
        "counties": county_entries,
        "totalBytes": overview_path.stat().st_size + sum(e["bytes"] for e in county_entries),
    }


if __name__ == "__main__":
    info = build_basemap()
    print(json.dumps(info, ensure_ascii=False, indent=2) if info else "no basemap")
