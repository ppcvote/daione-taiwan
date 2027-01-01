#!/usr/bin/env python3
"""Build a light national vector basemap from official open data.

Sources, both under 政府資料開放授權條款－第1版:
- 內政部國土測繪中心 dataset 73232, 國道及省道道路中線
- County, town, and village boundaries already built into app/public/data

The open road file covers national highways, provincial highways, and
expressways. County roads, township roads, and city streets are not in
that download, so this file is an overview, not a replacement for the
per-county raster basemap.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw"
DATA = ROOT / "app" / "public" / "data"
OUT = DATA / "basemap" / "national-light.pmtiles"
MANIFESTS = [
    DATA / "manifest.json",
    ROOT / "app" / "public" / "__cursor" / "assets" / "data" / "manifest.json",
]
ASSET_OUT = ROOT / "app" / "public" / "__cursor" / "assets" / "data" / "basemap" / "national-light.pmtiles"

DATASET_ID = "73232"
SOURCE_URL = (
    "https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/"
    "03D452C9-B893-4C58-A872-A9D73B58F27F/resource/"
    "36B0295C-2568-47BB-941D-B80DC5FBDE1E/download"
)
ZIP_PATH = RAW / "nlsc-road-73232.zip"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download_roads() -> Path:
    RAW.mkdir(parents=True, exist_ok=True)
    if ZIP_PATH.exists() and ZIP_PATH.stat().st_size > 1000:
        return ZIP_PATH
    request = urllib.request.Request(SOURCE_URL, headers={"User-Agent": "DaiOne-basemap/1"})
    with urllib.request.urlopen(request, timeout=180) as response, ZIP_PATH.open("wb") as handle:
        shutil.copyfileobj(response, handle)
    return ZIP_PATH


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def build() -> dict:
    if not shutil.which("ogr2ogr") or not shutil.which("tippecanoe"):
        raise SystemExit("需要 ogr2ogr 與 tippecanoe")
    download_roads()
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        with zipfile.ZipFile(ZIP_PATH) as archive:
            archive.extractall(work)
        shp = next(work.glob("*.shp"))
        roads = work / "roads.geojson"
        run([
            "ogr2ogr", "-f", "GeoJSON", "-t_srs", "EPSG:4326",
            "-select", "ROADCLASS1,ROADNAME,ROADNUM",
            str(roads), str(shp),
        ])
        slim = work / "roads-slim.geojson"
        payload = json.loads(roads.read_text(encoding="utf-8"))
        features = []
        for feature in payload["features"]:
            props = feature.get("properties") or {}
            name = (props.get("ROADNUM") or props.get("ROADNAME") or "").strip()
            features.append({
                "type": "Feature",
                "properties": {"class": props.get("ROADCLASS1") or "", "name": name},
                "geometry": feature.get("geometry"),
            })
        slim.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        layers = []
        for name, source, simplify, minzoom in (
            ("county", DATA / "boundary-county.geojson", "0.0004", 6),
            ("town", DATA / "boundary-town.geojson", "0.00025", 9),
            ("village", DATA / "boundary-village.geojson", "0.00015", 12),
        ):
            dest = work / f"{name}.geojson"
            run(["ogr2ogr", "-f", "GeoJSON", "-simplify", simplify, str(dest), str(source)])
            layers.append((name, dest, minzoom))

        OUT.parent.mkdir(parents=True, exist_ok=True)
        command = [
            "tippecanoe", "-o", str(OUT), "-Z6", "-z14", "--force",
            "--drop-densest-as-needed", "--extend-zooms-if-still-dropping",
            "--coalesce-densest-as-needed", "--detect-shared-borders",
            "--simplification=4",
            "-L", json.dumps({"file": str(slim), "layer": "roads", "minzoom": 6, "maxzoom": 14}),
        ]
        for name, dest, minzoom in layers:
            command.extend(["-L", json.dumps({"file": str(dest), "layer": name, "minzoom": minzoom, "maxzoom": 14})])
        command.extend([
            "-n", "DaiOne official light basemap",
            "-A", "內政部國土測繪中心",
            "-N", "政府資料開放授權條款第1版",
        ])
        run(command)

    info = {
        "path": "basemap/national-light.pmtiles",
        "bytes": OUT.stat().st_size,
        "sha256": sha256_file(OUT),
        "minzoom": 6,
        "maxzoom": 14,
        "agency": "內政部國土測繪中心",
        "datasetId": DATASET_ID,
        "title": "國道及省道道路中線，加上官方行政區界",
        "sourceUrl": "https://data.gov.tw/dataset/73232",
        "license": "政府資料開放授權條款－第1版",
        "note": "只有國道、省道、快速公路與行政區界。沒有縣道、鄉道與巷弄。",
    }
    for manifest_path in MANIFESTS:
        if not manifest_path.exists():
            continue
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest.setdefault("basemap", {})["light"] = info
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    if ASSET_OUT.parent.exists():
        ASSET_OUT.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(OUT, ASSET_OUT)
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return info


if __name__ == "__main__":
    build()
