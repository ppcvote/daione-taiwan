#!/usr/bin/env python3
"""Build a simplified Taiwan silhouette from official NLSC county boundaries.

Source: app/public/data/boundary-county.geojson, produced from
內政部國土測繪中心 dataset 7442. This script does not download a third-party outline.
"""

from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "app" / "public" / "data" / "boundary-county.geojson"
OUT_SVG = ROOT / "app" / "src" / "island-mark.json"
OUT_GEO = ROOT / "docs" / "brand" / "taiwan-silhouette.geojson"

MAINLAND_SKIP = {"澎湖縣", "金門縣", "連江縣"}
ISLANDS = {
    "penghu": "澎湖縣",
    "kinmen": "金門縣",
    "matsu": "連江縣",
}


def polygons(geom):
    if geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    if isinstance(geom, MultiPolygon):
        return list(geom.geoms)
    if hasattr(geom, "geoms"):
        out = []
        for part in geom.geoms:
            out.extend(polygons(part))
        return out
    return []


def largest(geom):
    parts = polygons(geom)
    if not parts:
        return geom
    return max(parts, key=lambda item: item.area)


def project(geom, bounds, width, height, pad):
    minx, miny, maxx, maxy = bounds
    span_x = max(maxx - minx, 1e-9)
    span_y = max(maxy - miny, 1e-9)
    scale = min((width - 2 * pad) / span_x, (height - 2 * pad) / span_y)
    ox = (width - span_x * scale) / 2
    oy = (height - span_y * scale) / 2

    def xy(x, y):
        return (ox + (x - minx) * scale, oy + (maxy - y) * scale)

    return xy


def ring_path(coords, xy):
    points = [xy(x, y) for x, y in coords]
    if len(points) < 3:
        return ""
    cmds = [f"M{points[0][0]:.2f} {points[0][1]:.2f}"]
    for x, y in points[1:]:
        cmds.append(f"L{x:.2f} {y:.2f}")
    cmds.append("Z")
    return " ".join(cmds)


def geom_path(geom, xy):
    parts = []
    for poly in polygons(geom):
        parts.append(ring_path(poly.exterior.coords, xy))
    return " ".join(part for part in parts if part)


def inset_mark(geom, box):
    simple = largest(geom).simplify(0.006, preserve_topology=True)
    if simple.is_empty or simple.area == 0 or len(simple.exterior.coords) < 8:
        simple = largest(geom)
    minx, miny, maxx, maxy = simple.bounds
    x, y, w, h = box
    xy = project(simple, (minx, miny, maxx, maxy), w, h, 0.4)

    def shifted(px, py):
        sx, sy = xy(px, py)
        return (x + sx, y + sy)

    return geom_path(simple, shifted)


def main():
    data = json.loads(SRC.read_text())
    by_name = {}
    for feature in data["features"]:
        name = feature["properties"].get("COUNTYNAME")
        by_name.setdefault(name, []).append(shape(feature["geometry"]))

    mainland = unary_union([geom for name, geoms in by_name.items() if name not in MAINLAND_SKIP for geom in geoms])
    mainland = largest(mainland).simplify(0.012, preserve_topology=True)

    view_w, view_h = 64, 80
    xy = project(mainland, mainland.bounds, view_w, view_h, 8.5)
    main_path = geom_path(mainland, xy)

    marks = {}
    boxes = {
        "matsu": (2.2, 3.4, 12, 9),
        "penghu": (2.0, 34.0, 12, 13),
        "kinmen": (2.2, 52.0, 12, 11),
    }
    for key, county in ISLANDS.items():
        geom = unary_union(by_name[county])
        marks[key] = inset_mark(geom, boxes[key])

    payload = {
        "viewBox": "0 0 64 80",
        "source": "內政部國土測繪中心 鄉鎮市區界線（縣市界），資料集 7442，經 pipeline/make_island.py 簡化",
        "main": main_path,
        "penghu": marks["penghu"],
        "kinmen": marks["kinmen"],
        "matsu": marks["matsu"],
    }
    OUT_SVG.parent.mkdir(parents=True, exist_ok=True)
    OUT_SVG.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")

    OUT_GEO.parent.mkdir(parents=True, exist_ok=True)
    features = [
        {
            "type": "Feature",
            "properties": {"name": "臺灣本島", "role": "main"},
            "geometry": mapping(mainland),
        }
    ]
    for key, county in ISLANDS.items():
        features.append(
            {
                "type": "Feature",
                "properties": {"name": county, "role": key},
                "geometry": mapping(unary_union(by_name[county]).simplify(0.008, preserve_topology=True)),
            }
        )
    OUT_GEO.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False))
    print(f"wrote {OUT_SVG} and {OUT_GEO}")
    print("main path length", len(main_path))


if __name__ == "__main__":
    main()
