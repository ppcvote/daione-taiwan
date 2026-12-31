#!/usr/bin/env python3
"""Hide shelter points whose official name or address uses a military term.

The rule lives in pipeline/military-shelter-filter.json. Set enabled to false
and re-run this script to restore the pre-filter files from
pipeline/work/military-shelter-backup/.

Removed names and coordinates are not written into published data or docs.
The count report is docs/evaluation/military-shelter-filter.json.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
ASSETS = ROOT / "app" / "public" / "__cursor" / "assets" / "data"
WORK = ROOT / "pipeline" / "work" / "military-shelter-backup"
CONFIG = Path(__file__).with_name("military-shelter-filter.json")
REPORT = ROOT / "docs" / "evaluation" / "military-shelter-filter.json"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_config() -> dict:
    return json.loads(CONFIG.read_text(encoding="utf-8"))


def layer_files(config: dict) -> list[str]:
    layers = list(config.get("layers") or [])
    files = []
    for layer in layers:
        files.append(layer)
        files.append(f"{layer}-quarantine")
    return files


def record_text(rec: dict, fields: list[str]) -> str:
    return " ".join(str(rec.get(field) or "") for field in fields)


def matched_terms(text: str, config: dict) -> list[str]:
    cleaned = text
    for phrase in config.get("ignorePhrases") or []:
        cleaned = cleaned.replace(phrase, "")
    return [term for term in config.get("terms") or [] if term in cleaned]


def backup_layer(layer: str, refresh: bool = False) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    src = DATA / f"{layer}.json"
    dest = WORK / f"{layer}.json"
    if src.exists() and (refresh or not dest.exists()):
        shutil.copy2(src, dest)


def restore_layer(layer: str) -> bool:
    src = WORK / f"{layer}.json"
    dest = DATA / f"{layer}.json"
    if not src.exists():
        return False
    shutil.copy2(src, dest)
    return True


def refresh_manifest(layers: list[str]) -> None:
    manifest_path = DATA / "manifest.json"
    if not manifest_path.exists():
        return
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    key_for = {
        "shelters": "shelters",
        "airraid": "airraid",
        "nuclear-shelter": "nuclearShelter",
    }
    for layer in layers:
        path = DATA / f"{layer}.json"
        if not path.exists():
            continue
        payload = json.loads(path.read_text(encoding="utf-8"))
        count = payload.get("count", len(payload.get("records") or []))
        base = layer[: -len("-quarantine")] if layer.endswith("-quarantine") else layer
        layer_key = key_for.get(base)
        if layer_key and layer_key in manifest.get("layers", {}):
            if layer.endswith("-quarantine"):
                manifest["layers"][layer_key]["quarantined"] = count
                manifest["layers"][layer_key]["quarantineSha256"] = sha256_file(path)
            else:
                manifest["layers"][layer_key]["count"] = count
                manifest["layers"][layer_key]["bytes"] = path.stat().st_size
                manifest["layers"][layer_key]["sha256"] = sha256_file(path)
        for item in manifest.get("files") or []:
            if item.get("path") == path.name:
                item["bytes"] = path.stat().st_size
                item["sha256"] = sha256_file(path)
    if "nuclear" in manifest and (DATA / "nuclear-shelter.json").exists():
        payload = json.loads((DATA / "nuclear-shelter.json").read_text(encoding="utf-8"))
        manifest["nuclear"]["shelter"] = payload.get("count", len(payload.get("records") or []))
    if manifest.get("files"):
        manifest["totalDataBytes"] = sum(
            item["bytes"] for item in manifest["files"] if not item.get("optional")
        )
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def sync_assets(layers: list[str]) -> None:
    if not ASSETS.exists():
        return
    for layer in layers:
        src = DATA / f"{layer}.json"
        if src.exists():
            shutil.copy2(src, ASSETS / src.name)
    manifest = DATA / "manifest.json"
    if manifest.exists():
        shutil.copy2(manifest, ASSETS / "manifest.json")


def apply_filter(refresh_backup: bool = False) -> dict:
    config = load_config()
    layers = layer_files(config)
    fields = config.get("fields") or ["n", "a"]
    report = {
        "enabled": bool(config.get("enabled")),
        "terms": config.get("terms") or [],
        "ignorePhrases": config.get("ignorePhrases") or [],
        "bareBaseIsNotMilitary": config.get("bareBaseIsNotMilitary") or "基地",
        "layers": {},
        "removed": 0,
        "removedPublished": 0,
        "removedQuarantine": 0,
    }
    if not config.get("enabled"):
        restored = []
        for layer in layers:
            if restore_layer(layer):
                restored.append(layer)
        refresh_manifest(layers)
        sync_assets(layers)
        report["restored"] = restored
        REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        return report

    for layer in layers:
        path = DATA / f"{layer}.json"
        if not path.exists():
            report["layers"][layer] = {"missing": True}
            continue
        backup_layer(layer, refresh=refresh_backup)
        source = WORK / f"{layer}.json"
        payload = json.loads(source.read_text(encoding="utf-8"))
        records = payload.get("records") or []
        kept = []
        term_counts = {term: 0 for term in config.get("terms") or []}
        removed = 0
        for rec in records:
            hits = matched_terms(record_text(rec, fields), config)
            if hits:
                removed += 1
                for term in hits:
                    term_counts[term] += 1
            else:
                kept.append(rec)
        payload["records"] = kept
        payload["count"] = len(kept)
        path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        report["layers"][layer] = {
            "before": len(records),
            "removed": removed,
            "after": len(kept),
            "termCounts": {term: count for term, count in term_counts.items() if count},
        }
        report["removed"] += removed
        if layer.endswith("-quarantine"):
            report["removedQuarantine"] += removed
        else:
            report["removedPublished"] += removed

    refresh_manifest(layers)
    sync_assets(layers)
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    refresh = "--refresh-backup" in __import__("sys").argv
    print(json.dumps(apply_filter(refresh_backup=refresh), ensure_ascii=False, indent=2))
