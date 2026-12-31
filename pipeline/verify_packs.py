#!/usr/bin/env python3
"""Check built pack files against the SHA-256 values in manifest.json."""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    manifest_path = DATA / "manifest.json"
    if not manifest_path.exists():
        print("missing", manifest_path)
        return 1
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    bad = []
    checked = 0
    for item in manifest.get("packFiles") or []:
        path = DATA / item["path"]
        checked += 1
        if not path.exists():
            bad.append(item["path"] + " missing")
            continue
        if sha256_file(path) != item["sha256"]:
            bad.append(item["path"])
        if path.stat().st_size != item["bytes"]:
            bad.append(item["path"] + " size")
    print(f"checked {checked}")
    print(f"mismatch {len(bad)}")
    for item in bad:
        print(item)
    return 1 if bad or checked == 0 else 0


if __name__ == "__main__":
    sys.exit(main())
