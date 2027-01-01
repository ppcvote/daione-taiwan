#!/usr/bin/env python3
"""Build compact download tiers from the already built official data files.

Tiers:
- first: county boundary, plus one county's air-raid, shelter, and AED points.
  If the county is unknown, the fallback is nationwide air-raid and shelters.
- core: the rest of the nationwide bundle, in the same compact encoding.
- optional: fault zones, gas stations, the 650 mm flood layer, tsunami-applicable shelters, and nuclear route text.

Point layers use columnar JSON and delta-encoded integer coordinates at 1e-6
degrees, then gzip. Other files are gzip copies of the built JSON or GeoJSON.
The uncompressed source files stay in place so the evaluation scripts and a
SHA-256 rebuild can still read them. The app downloads the gzip packs.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
ASSETS = ROOT / "app" / "public" / "__cursor" / "assets" / "data"
PACKS = DATA / "packs"

SLUGS = {
    "臺北市": "taipei",
    "新北市": "new-taipei",
    "桃園市": "taoyuan",
    "臺中市": "taichung",
    "臺南市": "tainan",
    "高雄市": "kaohsiung",
    "基隆市": "keelung",
    "新竹市": "hsinchu-city",
    "新竹縣": "hsinchu-county",
    "苗栗縣": "miaoli",
    "彰化縣": "changhua",
    "南投縣": "nantou",
    "雲林縣": "yunlin",
    "嘉義市": "chiayi-city",
    "嘉義縣": "chiayi-county",
    "屏東縣": "pingtung",
    "宜蘭縣": "yilan",
    "花蓮縣": "hualien",
    "臺東縣": "taitung",
    "澎湖縣": "penghu",
    "金門縣": "kinmen",
    "連江縣": "lienchiang",
}

POINT_LAYERS = [
    "shelters",
    "airraid",
    "aed",
    "fire",
    "police",
    "eoc",
    "hospitals",
    "nuclear-assembly",
    "nuclear-shelter",
    "stations",
    "landmarks",
    "supply",
    "water",
]
FIRST_LAYERS = ["airraid", "shelters", "aed"]
CORE_FILES = [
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
]
OPTIONAL_FILES = ["fault-zones.geojson", "gas.json", "flood-24h650.geojson", "tsunami-shelters.json", "nuclear-routes.json"]
POINT_KEYS = ["id", "n", "a", "c", "t", "v", "cap", "ph", "hz", "fl", "pl", "hr", "g", "gc", "s", "q", "al"]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_gzip(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))


def compact_records(records: list[dict], county: str | None = None) -> dict:
    rows = [rec for rec in records if county is None or rec.get("c") == county]
    rows.sort(key=lambda rec: (rec.get("x") is None, rec.get("x") or 0, rec.get("y") or 0, rec.get("id") or ""))
    columns = {key: [] for key in POINT_KEYS}
    xs: list[int | None] = []
    ys: list[int | None] = []
    prev_x = 0
    prev_y = 0
    for rec in rows:
        if rec.get("x") is None or rec.get("y") is None:
            xs.append(None)
            ys.append(None)
        else:
            x = int(round(float(rec["x"]) * 1_000_000))
            y = int(round(float(rec["y"]) * 1_000_000))
            xs.append(x - prev_x)
            ys.append(y - prev_y)
            prev_x, prev_y = x, y
        for key in POINT_KEYS:
            columns[key].append(rec.get(key) if rec.get(key) not in (None, "") else "")
    used = {key: values for key, values in columns.items() if any(value != "" for value in values)}
    return {"v": 1, "enc": "col-delta-1e6", "count": len(rows), "x": xs, "y": ys, **used}


def file_entry(path: Path, logical: str, tier: str, encoding: str) -> dict:
    return {
        "path": str(path.relative_to(DATA)).replace("\\", "/"),
        "logical": logical,
        "bytes": path.stat().st_size,
        "sha256": sha256_file(path),
        "tier": tier,
        "encoding": encoding,
    }


def build_packs() -> dict:
    if PACKS.exists():
        shutil.rmtree(PACKS)
    PACKS.mkdir(parents=True)

    point_records = {}
    for layer in POINT_LAYERS:
        payload = json.loads((DATA / f"{layer}.json").read_text(encoding="utf-8"))
        point_records[layer] = payload["records"] if isinstance(payload, dict) else payload

    pack_files = []
    county_packs = {}
    boundary_src = DATA / "boundary-county.geojson"
    # .pgz, not .gz: some static hosts add Content-Encoding: gzip for .gz and the
    # browser then inflates the body, so the downloaded bytes no longer match SHA-256.
    boundary_dst = PACKS / "first" / "boundary-county.geojson.pgz"
    write_gzip(boundary_dst, boundary_src.read_bytes())
    boundary_entry = file_entry(boundary_dst, "boundary-county.geojson", "first", "gzip")
    pack_files.append(boundary_entry)

    for county, slug in SLUGS.items():
        files = {}
        total = boundary_entry["bytes"]
        for layer in FIRST_LAYERS:
            raw = json.dumps(compact_records(point_records[layer], county), ensure_ascii=False, separators=(",", ":")).encode()
            dest = PACKS / "first" / slug / f"{layer}.json.pgz"
            write_gzip(dest, raw)
            entry = file_entry(dest, f"{layer}.json", "first", "col-delta-1e6+gzip")
            pack_files.append(entry)
            files[layer] = entry["path"]
            total += entry["bytes"]
        county_packs[county] = {"slug": slug, "files": files, "bytes": total}

    fallback_files = {}
    fallback_bytes = boundary_entry["bytes"]
    for layer in ("airraid", "shelters"):
        raw = json.dumps(compact_records(point_records[layer]), ensure_ascii=False, separators=(",", ":")).encode()
        dest = PACKS / "fallback" / f"{layer}.json.pgz"
        write_gzip(dest, raw)
        entry = file_entry(dest, f"{layer}.json", "fallback", "col-delta-1e6+gzip")
        pack_files.append(entry)
        fallback_files[layer] = entry["path"]
        fallback_bytes += entry["bytes"]

    core_files = []
    core_bytes = 0
    for name in CORE_FILES:
        src = DATA / name
        dest = PACKS / "core" / f"{name}.pgz"
        if name.endswith(".json") and name[:-5] in POINT_LAYERS:
            raw = json.dumps(compact_records(point_records[name[:-5]]), ensure_ascii=False, separators=(",", ":")).encode()
            encoding = "col-delta-1e6+gzip"
        else:
            raw = src.read_bytes()
            encoding = "gzip"
        write_gzip(dest, raw)
        entry = file_entry(dest, name, "core", encoding)
        pack_files.append(entry)
        core_files.append(entry["path"])
        core_bytes += entry["bytes"]

    optional_files = []
    optional_bytes = 0
    for name in OPTIONAL_FILES:
        src = DATA / name
        dest = PACKS / "optional" / f"{name}.pgz"
        write_gzip(dest, src.read_bytes())
        entry = file_entry(dest, name, "optional", "gzip")
        if name in {"gas.json", "tsunami-shelters.json"}:
            raw = json.dumps(compact_records(json.loads(src.read_text(encoding="utf-8"))["records"]), ensure_ascii=False, separators=(",", ":")).encode()
            write_gzip(dest, raw)
            entry = file_entry(dest, name, "optional", "col-delta-1e6+gzip")
        pack_files.append(entry)
        optional_files.append(entry["path"])
        optional_bytes += entry["bytes"]

    manifest_path = DATA / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["packEncoding"] = {
        "point": "col-delta-1e6",
        "coordScale": 1000000,
        "compression": "gzip",
        "note": "座標先乘 1,000,000 取整，再依排序後的前一點做差分。空座標保持 null。",
    }
    manifest["tiers"] = {
        "first": {
            "boundary": boundary_entry["path"],
            "boundaryBytes": boundary_entry["bytes"],
            "counties": county_packs,
            "fallback": {"files": fallback_files, "bytes": fallback_bytes},
        },
        "core": {"files": core_files, "bytes": core_bytes},
        "optional": {"files": optional_files, "bytes": optional_bytes},
    }
    manifest["packFiles"] = pack_files
    manifest["optionalFiles"] = OPTIONAL_FILES
    manifest["totalDataBytes"] = core_bytes
    manifest["optionalDataBytes"] = optional_bytes
    county_sizes = sorted(item["bytes"] for item in county_packs.values())
    manifest["firstPackBytes"] = {
        "min": county_sizes[0],
        "median": county_sizes[len(county_sizes) // 2],
        "max": county_sizes[-1],
        "fallback": fallback_bytes,
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    if ASSETS.exists():
        stale_packs = ASSETS / "packs"
        if stale_packs.exists():
            shutil.rmtree(stale_packs)
        shutil.copytree(DATA, ASSETS, dirs_exist_ok=True)

    summary = {
        "firstPackBytes": manifest["firstPackBytes"],
        "coreBytes": core_bytes,
        "optionalBytes": optional_bytes,
        "countyPacks": {county: item["bytes"] for county, item in county_packs.items()},
        "sourceCoreBytes": sum((DATA / name).stat().st_size for name in CORE_FILES),
    }
    out = ROOT / "docs" / "evaluation" / "pack-sizes.json"
    out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


if __name__ == "__main__":
    build_packs()
