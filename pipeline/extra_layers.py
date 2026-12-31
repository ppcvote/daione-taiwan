"""Nuclear, hospital, EPZ, and active-fault layers from official sources."""

from __future__ import annotations

import csv
import io
import json
import re
import shutil
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from pyproj import Transformer
from shapely.geometry import mapping, shape
from shapely.ops import transform as shp_transform, unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "pipeline" / "raw"
WORK = ROOT / "pipeline" / "work"
OUT = ROOT / "app" / "public" / "data"
SNAPSHOTS = ROOT / "pipeline" / "snapshots" / "nuclear"

NUCLEAR_ASSEMBLY_URL = "https://www.nusc.gov.tw/dataopen/index.php?id=104"
NUCLEAR_SHELTER_URL = "https://www.nusc.gov.tw/dataopen/index.php?id=106"
FAULT_CATALOG_URL = "https://www.gsmma.gov.tw/uploads/1719480931378tHI9XTJa.csv"
HOSPITAL_LIST_URL = "https://www.mohw.gov.tw/dl-97025-23d029a4-14c2-4ae9-a057-7a32d3885839.html"
MOHW_ORG_URL = "https://www.mohw.gov.tw/dl-96581-66dbb751-f83a-416a-a998-893222e20fef.html"
EPZ_LAW_URL = "https://erss.nusc.gov.tw/law/LawContent.aspx?id=GL000149"

COUNTIES = [
    "臺北市", "新北市", "基隆市", "桃園市", "新竹市", "新竹縣", "苗栗縣", "臺中市",
    "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "臺南市", "高雄市", "屏東縣",
    "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣",
]

# Official county doorplate datasets. Used only to match hospital addresses.
DOORPLATE_DATASETS = {
    "臺北市": "155472",
    "新北市": "168887",
    "桃園市": "157689",
    "臺中市": "173641",
    "臺南市": "120044",
    "高雄市": "172400",
    "新竹縣": "172380",
    "新竹市": "157547",
    "苗栗縣": "174162",
    "彰化縣": "170727",
    "雲林縣": "166201",
    "嘉義縣": "172873",
    "屏東縣": "170847",
    "花蓮縣": "175221",
    "臺東縣": "165619",
    "澎湖縣": "170852",
    "金門縣": "171571",
    "嘉義市": "179401",
    "南投縣": "179397",
}

# Transcribed from 核安會法規頁「核一、二、三廠緊急應變計畫區8公里範圍之村（里）行政區」
# 公告日期 111-02-10，會技字第11100019313號。114-07-16 檢討後仍維持同一村里範圍。
EPZ_VILLAGES = {
    "核一廠": [
        ("新北市", "石門區", ["山溪里", "茂林里", "草里里", "乾華里", "富基里", "石門里", "尖鹿里", "老梅里", "德茂里"]),
        ("新北市", "金山區", ["永興里", "西湖里", "三界里", "兩湖里", "五湖里", "六股里", "重和里", "清泉里", "萬壽里", "磺港里", "美田里"]),
        ("新北市", "三芝區", ["橫山里", "茂長里", "圓山里", "新庄里"]),
    ],
    "核二廠": [
        ("新北市", "萬里區", ["大鵬里", "中幅里", "北基里", "崁腳里", "野柳里", "萬里里", "龜吼里", "磺潭里", "雙興里", "溪底里"]),
        ("新北市", "金山區", ["豐漁里", "三界里", "大同里", "五湖里", "六股里", "西湖里", "和平里", "美田里", "重和里", "清泉里", "萬壽里", "磺港里", "金美里", "永興里", "兩湖里"]),
        ("新北市", "石門區", ["草里里"]),
        ("基隆市", "中山區", ["中和里", "文化里", "和慶里", "協和里", "德安里"]),
        ("基隆市", "安樂區", ["中崙里", "內寮里", "新崙里", "武崙里"]),
        ("基隆市", "七堵區", ["瑪西里", "友二里", "瑪東里"]),
    ],
    "核三廠": [
        ("屏東縣", "恆春鎮", ["大光里", "山海里", "山腳里", "水泉里", "南灣里", "城西里", "城南里", "城北里", "德和里", "墾丁里", "龍水里", "四溝里", "網紗里", "鵝鑾里", "仁壽里", "頭溝里"]),
        ("屏東縣", "滿州鄉", ["永靖村", "港口村"]),
    ],
}

FULLWIDTH = str.maketrans("０１２３４５６７８９－", "0123456789-")


def log(msg: str) -> None:
    print(msg, flush=True)


def download(url: str, dest: Path, timeout: int = 120) -> tuple[bool, str]:
    import build
    return build.curl_download(url, dest, timeout=timeout)


def doorplate_file_usable(path: Path) -> bool:
    """Reject catalog pages that only point at another download, such as a Drive link."""
    if not path.exists() or path.stat().st_size < 200:
        return False
    head = path.read_bytes()[:800]
    text = ""
    for enc in ("utf-8-sig", "utf-8", "cp950"):
        try:
            text = head.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if not text:
        text = head.decode("utf-8", errors="replace")
    lowered = text.lower()
    if "地圖網址" in text or "drive.google.com" in lowered or "docs.google.com" in lowered:
        return False
    if text.lstrip().startswith("<"):
        return False
    return True


def download_doorplate(url: str, dest: Path) -> tuple[bool, str]:
    """Download a large official doorplate file, resuming only when the host allows it."""
    import build
    url = (url or "").strip()
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")

    def run(resume: bool) -> subprocess.CompletedProcess:
        cmd = [
            "curl", "-fL", "--retry", "1", "--retry-delay", "2",
            "--connect-timeout", "12", "--max-time", "900",
            "-A", build.UA, "-o", str(tmp), url,
        ]
        if resume and tmp.exists() and tmp.stat().st_size > 0:
            cmd[2:2] = ["-C", "-"]
        return subprocess.run(cmd, capture_output=True, text=True)

    proc = run(True)
    err = (proc.stderr or proc.stdout or "").strip()
    if proc.returncode == 33 or "byte ranges" in err:
        if tmp.exists():
            tmp.unlink()
        proc = run(False)
    if proc.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 200:
        err_lines = (proc.stderr or proc.stdout or f"curl exit {proc.returncode}").strip().splitlines()
        return False, err_lines[-1] if err_lines else f"curl exit {proc.returncode}"
    head = tmp.read_bytes()[:400]
    if build.looks_like_html(head) and dest.suffix.lower() not in {".html", ".htm"}:
        tmp.unlink()
        return False, "response was HTML, not the data file"
    tmp.replace(dest)
    return True, "ok"


def fetch_json(url: str):
    import build
    return build.fetch_json(url)


def norm_text(value: str) -> str:
    text = str(value or "").translate(FULLWIDTH)
    text = text.replace("臺", "台").replace("脚", "腳").replace(" ", "").replace("　", "")
    text = text.replace("（", "(").replace("）", ")")
    return text


CN_DIGITS = str.maketrans("〇零○一二三四五六七八九", "000123456789")


def match_address(value: str) -> str:
    """Normalize an official address only for comparison. Coordinates are never inferred from this text."""
    text = norm_text(value).replace("○", "0")
    text = re.sub(r"[〇零一二三四五六七八九]+", lambda m: m.group(0).translate(CN_DIGITS), text)
    text = re.sub(r"號之(\d+)", r"之\1號", text)
    return text


def county_of(text: str) -> str:
    raw = str(text or "").replace("台", "臺")
    for county in COUNTIES:
        if raw.startswith(county) or county in raw[:6]:
            return county
    return ""


def town_of(text: str, county: str) -> str:
    raw = str(text or "").replace("台", "臺")
    rest = raw[len(county):] if county and raw.startswith(county) else raw
    match = re.match(r"(.{1,3}[區鄉鎮市])", rest)
    return match.group(1) if match else ""


def parse_latlon(text: str) -> tuple[float, float] | None:
    nums = re.findall(r"\d+(?:\.\d+)?", str(text or ""))
    if len(nums) < 2:
        return None
    lat, lon = float(nums[0]), float(nums[1])
    if 21.7 <= lat <= 26.5 and 118.0 <= lon <= 122.2:
        return lon, lat
    if 21.7 <= lon <= 26.5 and 118.0 <= lat <= 122.2:
        return lat, lon
    return None


def source_meta(dataset_id: str, agency: str, url: str, retrieved: str, title: str) -> dict:
    return {
        "datasetId": dataset_id,
        "agency": agency,
        "title": title,
        "url": url,
        "retrievedAt": retrieved,
        "license": "政府資料開放授權條款－第1版",
    }


def read_csv_rows(path: Path, encoding: str | None = None) -> list[list[str]]:
    raw = path.read_bytes()
    if encoding:
        text = raw.decode(encoding)
    else:
        for enc in ("utf-8-sig", "utf-8", "cp950"):
            try:
                text = raw.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        else:
            text = raw.decode("cp950", errors="replace")
    return list(csv.reader(io.StringIO(text)))


def fetch_extra(retrieved: str) -> dict:
    RAW.mkdir(parents=True, exist_ok=True)
    report = {"retrievedAt": retrieved, "files": {}, "failures": []}

    def grab(key: str, url: str, filename: str, timeout: int = 120) -> None:
        dest = RAW / filename
        if dest.exists() and dest.stat().st_size > 200:
            report["files"][key] = {"ok": True, "url": url, "path": str(dest), "cached": True, "bytes": dest.stat().st_size}
            return
        ok, msg = download(url, dest, timeout=timeout)
        if ok:
            report["files"][key] = {"ok": True, "url": url, "path": str(dest), "bytes": dest.stat().st_size}
        else:
            report["files"][key] = {"ok": False, "url": url, "error": msg}
            report["failures"].append({"key": key, "url": url, "error": msg})
            log(f"  extra miss {key}: {msg}")

    log("== fetch nuclear, hospital, fault sources ==")
    grab("nuclear-assembly", NUCLEAR_ASSEMBLY_URL, "nuclear-assembly.csv")
    grab("nuclear-shelter", NUCLEAR_SHELTER_URL, "nuclear-shelter.csv")
    grab("fault-catalog", FAULT_CATALOG_URL, "fault-catalog.csv")
    grab("hospital-list", HOSPITAL_LIST_URL, "emergency-hospitals.pdf", timeout=90)
    grab("mohw-orgs", MOHW_ORG_URL, "mohw-orgs.ods", timeout=120)
    grab("epz-law", EPZ_LAW_URL, "epz-law.html", timeout=60)

    # Alternate official air-raid URLs, one attempt each. Do not bypass blocks.
    retries = {
        "yunlin-opendata": "https://opendata.yunlin.gov.tw/Common/OpenDataFileHit.ashx?fsn=903FFD7658D30967",
        "yunlin-police-pdf": "https://ws.yunlin.gov.tw/Download.ashx?u=LzAwMS9VcGxvYWQvNjEyL3JlbGZpbGUvMjIyNDYvNjA0NDY5LzExYmVkMzQ2LTBmYmYtNDJhMC1hMGI5LTQ0NTRlMGZiYmIwYy5wZGY%3d&n=5YWs5q2j5rS%2b5Ye65omALnBkZg%3d%3d",
        "chiayi-police-site": "https://www.cypb.gov.tw/",
        "chiayi-county-opendata": "https://opendata.cyhg.gov.tw/",
    }
    report["airraidRetries"] = {}
    previous = WORK / "extra-fetch.json"
    cached_retries = {}
    if previous.exists():
        try:
            cached_retries = json.loads(previous.read_text(encoding="utf-8")).get("airraidRetries") or {}
        except json.JSONDecodeError:
            cached_retries = {}
    for key, url in retries.items():
        if key in cached_retries:
            report["airraidRetries"][key] = cached_retries[key]
            log(f"  airraid retry {key}: already attempted once")
            continue
        dest = RAW / f"retry-{key}.bin"
        ok, msg = download(url, dest, timeout=40)
        report["airraidRetries"][key] = {"ok": ok, "url": url, "error": None if ok else msg, "bytes": dest.stat().st_size if ok else 0}
        log(f"  airraid retry {key}: {'ok' if ok else msg}")

    catalog = RAW / "fault-catalog.csv"
    if catalog.exists():
        rows = list(csv.DictReader(catalog.read_text(encoding="utf-8-sig").splitlines()))
        fault_dir = RAW / "faults"
        fault_dir.mkdir(exist_ok=True)
        for row in rows:
            if row.get("地質敏感區類型") != "活動斷層地質敏感區":
                continue
            url = (row.get("下載連結") or "").strip()
            code = row.get("地質敏感區編號") or ""
            if not url.startswith("http"):
                report["failures"].append({"key": code, "error": "catalog row has no download link", "name": row.get("地質敏感區名稱")})
                continue
            ext = url.rsplit(".", 1)[-1]
            dest = fault_dir / f"{code}.{ext}"
            if dest.exists() and dest.stat().st_size > 200:
                continue
            ok, msg = download(url, dest, timeout=90)
            if not ok:
                report["failures"].append({"key": code, "url": url, "error": msg})
                log(f"  fault miss {code}: {msg}")
    (WORK / "extra-fetch.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def build_nuclear(retrieved: str) -> tuple[list[dict], list[dict], list[dict], list[dict]]:
    assembly, assembly_bad = [], []
    shelter, shelter_bad = [], []
    path = RAW / "nuclear-assembly.csv"
    if path.exists():
        rows = read_csv_rows(path, "utf-8-sig")
        header_idx = next(i for i, row in enumerate(rows) if row and "名稱" in row[0])
        src = source_meta("102114", "核能安全委員會", NUCLEAR_ASSEMBLY_URL, retrieved, "核子事故集結點")
        for i, row in enumerate(rows[header_idx + 1 :], start=1):
            if len(row) < 4 or not row[0].strip() or row[0].startswith("名稱"):
                continue
            district = row[2].strip()
            county = county_of(district)
            town = town_of(district, county)
            parsed = parse_latlon(row[1])
            rec = {
                "id": f"nuc-asm-{i}",
                "name": row[0].strip(),
                "address": f"{district}{row[3].strip()}",
                "county": county,
                "town": town,
                "village": row[3].strip(),
                "hazards": row[4].strip() if len(row) > 4 else "核子事故",
                "sourceId": "102114",
                "source": src,
                "coordQuality": "ok",
            }
            if not parsed:
                rec["coordQuality"] = "missing_or_invalid"
                assembly_bad.append(rec)
                continue
            rec["lon"], rec["lat"] = parsed
            assembly.append(rec)

    path = RAW / "nuclear-shelter.csv"
    if path.exists():
        rows = read_csv_rows(path, "cp950")
        header_idx = next(i for i, row in enumerate(rows) if row and row[0].strip() == "區別")
        src = source_meta("102434", "核能安全委員會", NUCLEAR_SHELTER_URL, retrieved, "核子事故民眾安置收容所")
        seen = set()
        seq = 0
        for row in rows[header_idx + 1 :]:
            if len(row) < 4:
                continue
            names = [part.strip() for part in re.split(r"[/／]", row[2].replace("\n", " ")) if part.strip()]
            coords = [part.strip() for part in row[3].split("/") if part.strip()]
            district = row[0].strip()
            county = county_of(district)
            for idx, name in enumerate(names):
                key = (name, coords[idx] if idx < len(coords) else "")
                if key in seen:
                    continue
                seen.add(key)
                seq += 1
                rec = {
                    "id": f"nuc-shl-{seq}",
                    "name": name,
                    "address": name,
                    "county": county,
                    "town": town_of(district, county),
                    "village": row[1].strip(),
                    "placement": f"服務村里：{district}{row[1].strip()}",
                    "hazards": row[4].strip() if len(row) > 4 else "核子事故",
                    "sourceId": "102434",
                    "source": src,
                    "coordQuality": "ok",
                }
                parsed = parse_latlon(coords[idx]) if idx < len(coords) else None
                if not parsed:
                    rec["coordQuality"] = "no_official_coordinate"
                    rec["lon"] = None
                    rec["lat"] = None
                    shelter.append(rec)
                    continue
                rec["lon"], rec["lat"] = parsed
                shelter.append(rec)
    log(f"  nuclear assembly {len(assembly)} quarantine {len(assembly_bad)}; shelters {len(shelter)}")
    return assembly, assembly_bad, shelter, shelter_bad


def build_epz(retrieved: str) -> dict:
    village_path = OUT / "boundary-village.geojson"
    if not village_path.exists():
        return {"count": 0, "unmatched": ["村里界尚未建立"], "features": []}
    villages = json.loads(village_path.read_text(encoding="utf-8"))
    index = {}
    for feat in villages.get("features") or []:
        props = feat.get("properties") or {}
        key = (
            norm_text(props.get("COUNTYNAME")),
            norm_text(props.get("TOWNNAME")).replace("洲", "州"),
            norm_text(props.get("VILLNAME")),
        )
        index[key] = feat
    features = []
    unmatched = []
    plant_for = {}
    for plant, groups in EPZ_VILLAGES.items():
        for county, town, names in groups:
            for village in names:
                key = (norm_text(county), norm_text(town).replace("洲", "州"), norm_text(village))
                feat = index.get(key)
                if not feat:
                    unmatched.append(f"{plant} {county}{town}{village}")
                    continue
                plant_for.setdefault(key, []).append(plant)
    seen = set()
    for plant, groups in EPZ_VILLAGES.items():
        for county, town, names in groups:
            for village in names:
                key = (norm_text(county), norm_text(town).replace("洲", "州"), norm_text(village))
                if key in seen or key not in index:
                    continue
                seen.add(key)
                feat = index[key]
                geom = shape(feat["geometry"]).simplify(0.00012, preserve_topology=True)
                features.append({
                    "type": "Feature",
                    "properties": {
                        "county": county,
                        "town": town,
                        "village": village,
                        "plants": "、".join(plant_for.get(key) or [plant]),
                        "derived": True,
                        "label": "依官方公告村里名單套疊村里界，不是核安會直接發布的範圍圖",
                        "announcementDate": "111-02-10",
                        "reviewDate": "114-07-16",
                        "sourceUrl": EPZ_LAW_URL,
                        "retrievedAt": retrieved,
                    },
                    "geometry": mapping(geom),
                })
    out = {"type": "FeatureCollection", "features": features}
    (OUT / "epz-villages.geojson").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log(f"  epz villages {len(features)} unmatched {len(unmatched)}")
    return {"count": len(features), "unmatched": unmatched, "bytes": (OUT / "epz-villages.geojson").stat().st_size}


def split_hospital_names(lines: list[str]) -> list[str]:
    """Some official list rows stack two hospitals under one sequence number."""
    groups = [[]]
    complete = ("醫院", "院區", "服務處", "分院", "總院", "療養院")
    starters = ("國立", "國軍", "市立", "縣立", "台灣", "臺灣", "醫療", "基督", "天主", "佛教", "長庚", "中國", "彰化", "新竹", "臺北", "台北", "高雄", "衛生", "振興", "馬偕")
    for line in lines:
        current = "".join(groups[-1])
        if current.endswith(complete) and line.startswith(starters) and len(line) >= 6:
            groups.append([line])
        else:
            groups[-1].append(line)
    return ["".join(group) for group in groups if "".join(group)]


GRADE_HEAD = re.compile(r"^[*＊]?(重度級|中度級|一般級)(?:$|具備|[*＊])")


def _page_items(page) -> list[tuple[int, int, str]]:
    items = []
    for node in page.findall("text"):
        text = "".join(node.itertext()).strip()
        if text:
            items.append((int(node.attrib["top"]), int(node.attrib["left"]), text))
    return items


def _join_grade_lines(lines: list[tuple[int, int, str]]) -> list[str]:
    """Group grade fragments into one official grade per numbered row."""
    ordered = sorted(lines, key=lambda item: (item[0], item[1]))
    clustered = []
    for y, x, text in ordered:
        if clustered and abs(clustered[-1][0] - y) <= 8:
            clustered[-1][1].append((x, text))
            clustered[-1][0] = min(clustered[-1][0], y)
        else:
            clustered.append([y, [(x, text)]])
    blocks = []
    pending_star = False
    for _y, parts in clustered:
        text = "".join(part for _x, part in sorted(parts))
        if text in {"*", "＊"}:
            pending_star = True
            continue
        if pending_star and not text.startswith(("*", "＊")):
            text = "*" + text
        pending_star = False
        if GRADE_HEAD.match(text) or not blocks:
            blocks.append(text)
        else:
            blocks[-1] += text
    return blocks


def parse_hospital_pdf(path: Path) -> list[dict]:
    xml_path = WORK / "emergency-hospitals.xml"
    subprocess.run(["pdftohtml", "-xml", "-i", str(path), str(xml_path)], check=True, capture_output=True)
    root = ET.parse(xml_path).getroot()
    rows = []
    for page in root.findall("page"):
        items = _page_items(page)
        if not any(150 <= x < 230 and text in COUNTIES for _y, x, text in items):
            continue
        footer_y = min((y for y, _x, text in items if text == "共" or text.startswith("全國合計")), default=10**9)
        seqs = sorted((y, text) for y, x, text in items if x < 80 and text.isdigit() and 140 < y < footer_y)
        name_items = [
            item for item in items
            if 220 <= item[1] < 500 and 140 < item[0] < footer_y - 8
            and item[2] not in {"-", "－", "(", ")", "（", "）"}
            and not item[2].isdigit()
        ]

        def cluster_names(seq_y):
            chosen = [item for item in name_items if abs(item[0] - seq_y) <= 24]
            changed = True
            while changed:
                changed = False
                ys = [item[0] for item in chosen] or [seq_y]
                for item in name_items:
                    if item in chosen:
                        continue
                    if min(abs(item[0] - yy) for yy in ys) <= 26:
                        chosen.append(item)
                        changed = True
            return chosen

        for y, num in seqs:
            band = [item for item in items if abs(item[0] - y) <= 16]
            county = next((text for _, x, text in band if 150 <= x < 230 and text in COUNTIES), "")
            if not county:
                continue
            region = next((text for _, x, text in band if 80 <= x < 150 and text.endswith("區")), "")
            name_lines = [text for _, _, text in sorted(cluster_names(y))]
            if not name_lines:
                continue
            rows.append({
                "seq": num,
                "region": region,
                "county": county,
                "names": split_hospital_names(name_lines),
            })
    # Grade text can start at the bottom of one page and finish on the next.
    # Re-read in document order with a page offset so lines stay sorted.
    grade_lines = []
    for page_index, page in enumerate(root.findall("page")):
        items = _page_items(page)
        if not any(150 <= x < 230 and text in COUNTIES for _y, x, text in items):
            continue
        footer_y = min((y for y, _x, text in items if text == "共" or text.startswith("全國合計")), default=10**9)
        for y, x, text in items:
            if not (490 <= x < 655 and 140 < y < footer_y):
                continue
            if re.fullmatch(r"\d{2,3}/\d{2}/\d{2}", text) or text.isdigit():
                continue
            if text in {"能力分級", "緊急醫療", "效期"} or "家" in text:
                continue
            grade_lines.append((page_index * 10000 + y, x, text))
    grades = _join_grade_lines(grade_lines)
    if len(grades) != len(rows):
        raise RuntimeError(f"hospital grade rows {len(grades)} != numbered rows {len(rows)}")
    records = []
    seen = set()
    for row, grade in zip(rows, grades):
        if "級" not in grade:
            raise RuntimeError(f"hospital grade missing for {row['county']} {row['names']}")
        for name in row["names"]:
            key = (row["county"], name)
            if key in seen:
                continue
            seen.add(key)
            records.append({
                "seq": row["seq"],
                "region": row["region"],
                "county": row["county"],
                "name": name,
                "grade": grade,
                "officialRows": len(rows),
            })
    return records


def parse_mohw_orgs(path: Path) -> list[dict]:
    with zipfile.ZipFile(path) as zf:
        xml = zf.read("content.xml")
    # ODS repeats cells; stream rows and keep the first six text cells.
    rows = []
    ns = {"table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0", "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0"}
    for _event, elem in ET.iterparse(io.BytesIO(xml), events=("end",)):
        if elem.tag != f"{{{ns['table']}}}table-row":
            continue
        cells = []
        for cell in list(elem):
            if not cell.tag.endswith("table-cell"):
                continue
            repeat = int(cell.attrib.get(f"{{{ns['table']}}}number-columns-repeated") or 1)
            text = "".join(cell.itertext()).strip()
            for _ in range(min(repeat, 8)):
                cells.append(text)
                if len(cells) >= 6:
                    break
            if len(cells) >= 6:
                break
        if cells and cells[0] not in ("機構代碼", "Field1", ""):
            rows.append({
                "code": cells[0],
                "name": cells[1] if len(cells) > 1 else "",
                "phone": cells[2] if len(cells) > 2 else "",
                "town": cells[3] if len(cells) > 3 else "",
                "address": cells[4] if len(cells) > 4 else "",
            })
        elem.clear()
    return rows


def load_nhi_orgs() -> list[dict]:
    rows = []
    for name, url in (
        ("nhi-medical-center.csv", "https://info.nhi.gov.tw/api/iode0000s01/Dataset?rId=A21030000I-D21004-001"),
        ("nhi-regional.csv", "https://info.nhi.gov.tw/api/iode0000s01/Dataset?rId=A21030000I-D21005-001"),
        ("nhi-district.csv", "https://info.nhi.gov.tw/api/iode0000s01/Dataset?rId=A21030000I-D21006-001"),
    ):
        path = RAW / name
        if not path.exists() or path.stat().st_size < 200:
            download(url, path, timeout=90)
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8-sig")
        for row in csv.DictReader(io.StringIO(text)):
            rows.append({
                "code": row.get("醫事機構代碼") or "",
                "name": row.get("醫事機構名稱") or "",
                "phone": row.get("電話") or "",
                "town": "",
                "address": row.get("地址") or "",
            })
    return rows


def match_org(hospital: dict, orgs: list[dict]) -> dict | None:
    def core(value: str) -> str:
        text = norm_text(value)
        for ch in "()（）-－、,， ":
            text = text.replace(ch, "")
        return text

    want = core(hospital["name"])
    county = hospital["county"]
    exact = []
    partial = []
    for org in orgs:
        addr = org.get("address") or ""
        town = org.get("town") or ""
        if county.replace("臺", "台") not in norm_text(addr + town):
            continue
        name = core(org.get("name"))
        if name == want:
            exact.append(org)
        elif want and name and (want in name or name in want) and min(len(want), len(name)) >= 4:
            partial.append(org)
    if len(exact) == 1:
        return exact[0]
    if len(exact) > 1:
        return {"ambiguous": exact}
    if len(partial) == 1:
        hit = dict(partial[0])
        hit["partial"] = True
        return hit
    if len(partial) > 1:
        return {"ambiguous": partial}
    return None


def _resource_period(text: str) -> tuple[int, int] | None:
    match = re.search(r"(\d{2,3})\s*年\s*(\d{1,2})\s*月", text or "")
    if match:
        return int(match.group(1)), int(match.group(2))
    match = re.search(r"(\d{2,3})\s*年", text or "")
    if match:
        return int(match.group(1)), 0
    return None


def _resource_stem(text: str) -> str:
    text = (text or "").replace("（", "(").replace("）", ")").replace("座標", "坐標")
    text = re.sub(r"\d{2,3}\s*年\s*\d{0,2}\s*月?", "", text)
    text = text.replace("()", "")
    return re.sub(r"\s+", "", text)


def quality_csv_urls(nid: str, primary_urls: list[str]) -> dict[str, str]:
    """Map a county download URL to the official quality-platform CSV, when one exists."""
    import build
    mapping = {}
    for row in build.resource_urls(nid):
        url = (row.get("url") or "").strip()
        quality = ((row.get("quality") or {}).get("csv") or "").strip()
        if url in primary_urls and quality:
            mapping[url] = quality
    return mapping


def dataset_csv_urls(nid: str) -> list[str]:
    """Return current official doorplate files, not every historical snapshot."""
    data = fetch_json(f"https://data.gov.tw/api/v2/rest/dataset/{nid}")
    if not isinstance(data, dict):
        return []
    result = data.get("result") or data
    resources = []
    for res in result.get("distribution") or []:
        fmt = (res.get("resourceFormat") or "").upper()
        url = (res.get("resourceDownloadUrl") or "").strip()
        desc = res.get("resourceDescription") or ""
        if not url or "描述" in desc or url.lower().endswith((".xml", ".xls")):
            continue
        if fmt not in ("CSV", "JSON", "XLSX", ""):
            continue
        resources.append({"fmt": fmt, "url": url, "desc": desc})
    if not resources:
        return []
    for preferred in ("CSV", "JSON", "XLSX", ""):
        chosen = [item for item in resources if item["fmt"] == preferred or (preferred == "" and not item["fmt"])]
        if chosen:
            break
    else:
        chosen = resources
    dated = [(item, _resource_period(item["desc"])) for item in chosen]
    stems = {_resource_stem(item["desc"]) for item, period in dated if period}
    if len(chosen) > 1 and stems and len(stems) == 1 and all(period for _item, period in dated):
        newest = max(period for _item, period in dated)
        chosen = [item for item, period in dated if period == newest]
    urls = []
    seen = set()
    for item in chosen:
        if item["url"] in seen:
            continue
        seen.add(item["url"])
        urls.append(item["url"])
    return urls


def town_code_map() -> dict[str, tuple[str, str]]:
    path = OUT / "boundary-village.geojson"
    mapping_out = {}
    if not path.exists():
        return mapping_out
    data = json.loads(path.read_text(encoding="utf-8"))
    for feat in data.get("features") or []:
        props = feat.get("properties") or {}
        code = str(props.get("VILLCODE") or "")
        if len(code) >= 8:
            mapping_out[code[:8]] = (props.get("COUNTYNAME") or "", props.get("TOWNNAME") or "")
    return mapping_out


def base_number(value: str) -> str:
    text = match_address(value)
    match = re.search(r"\d+(?:之\d+)?號?", text)
    if not match:
        return ""
    num = match.group(0)
    return num if num.endswith("號") else num + "號"


def door_columns(header: list[str]) -> dict[str, int]:
    found = {}
    for i, name in enumerate(header):
        key = norm_text(name).lower()
        if any(token in key for token in ("鄉鎮市區代碼", "行政區域代碼", "areacode", "towncode")):
            found["towncode"] = i
        elif any(token in key for token in ("鄉鎮市區", "town", "區名")) and "代碼" not in key and "code" not in key:
            found.setdefault("town", i)
        elif key in ("村里", "village") or key.endswith("村里"):
            found["village"] = i
        elif any(token in key for token in ("街路", "街_路", "street", "road", "路名", "路段")):
            found["road"] = i
        elif key in ("地址", "address", "doorplate"):
            found["address"] = i
        elif key in ("地區", "area"):
            found["area"] = i
        elif key in ("巷", "lane") or key.endswith("巷"):
            found["lane"] = i
        elif key in ("弄", "alley") or key.endswith("弄"):
            found["alley"] = i
        elif key in ("號", "number", "housenumber") or (key.endswith("號") and "樓" not in key):
            found["number"] = i
        elif any(token in key for token in ("橫座標", "橫坐標", "x_3826", "twd97x", "coord_x", "x坐標", "x坐标", "xcoordinate")) or key == "x":
            found["x"] = i
        elif any(token in key for token in ("縱座標", "縱坐標", "y_3826", "twd97y", "coord_y", "y坐標", "y坐标", "ycoordinate")) or key == "y":
            found["y"] = i
        elif any(token in key for token in ("經度", "lon", "lng", "wgs84x")):
            found["lon"] = i
        elif any(token in key for token in ("緯度", "lat", "wgs84y")):
            found["lat"] = i
    return found


def iter_table(path: Path):
    suffix = path.suffix.lower()
    if suffix == ".json":
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        rows = data if isinstance(data, list) else data.get("data") or data.get("features") or []
        if rows and isinstance(rows[0], dict):
            header = list(rows[0].keys())
            yield header
            for row in rows:
                yield [str(row.get(col, "")) for col in header]
        return
    if suffix in {".xlsx", ".ods"}:
        csv_path = path.with_suffix(".converted.csv")
        subprocess.run(["ogr2ogr", "-f", "CSV", str(csv_path), str(path)], check=False, capture_output=True)
        if csv_path.exists():
            path = csv_path
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "cp950"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        text = raw.decode("cp950", errors="replace")
    reader = csv.reader(io.StringIO(text))
    for row in reader:
        yield row


def load_admin_polygons() -> tuple[dict, dict]:
    from shapely.validation import make_valid

    counties = {}
    towns = {}
    county_path = OUT / "boundary-county.geojson"
    village_path = OUT / "boundary-village.geojson"
    if county_path.exists():
        for feat in json.loads(county_path.read_text(encoding="utf-8")).get("features") or []:
            name = ((feat.get("properties") or {}).get("COUNTYNAME") or "").replace("台", "臺")
            if name and feat.get("geometry"):
                counties[name] = make_valid(shape(feat["geometry"]))
    grouped = {}
    if village_path.exists():
        for feat in json.loads(village_path.read_text(encoding="utf-8")).get("features") or []:
            props = feat.get("properties") or {}
            county = (props.get("COUNTYNAME") or "").replace("台", "臺")
            town = props.get("TOWNNAME") or ""
            if county and town and feat.get("geometry"):
                grouped.setdefault((county, town), []).append(make_valid(shape(feat["geometry"])))
    for key, geoms in grouped.items():
        towns[key] = unary_union(geoms)
    return counties, towns


def project_doorplate(x: float, y: float, county: str, county_poly) -> tuple[float, float] | None:
    """Convert official TWD97 doorplate coordinates. Keep a point only if it falls in the named county."""
    from shapely.geometry import Point

    if 118.0 <= x <= 122.2 and 21.7 <= y <= 26.5:
        return x, y
    if 118.0 <= y <= 122.2 and 21.7 <= x <= 26.5:
        return y, x
    if not (x > 1000 and y > 1000):
        return None
    options = []
    for epsg in (3826, 3825):
        lon, lat = Transformer.from_crs(epsg, 4326, always_xy=True).transform(x, y)
        if 118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5:
            options.append((epsg, lon, lat))
    if not options:
        return None
    if county_poly is not None:
        inside = [item for item in options if county_poly.buffer(0.02).contains(Point(item[1], item[2]))]
        if len(inside) == 1:
            return inside[0][1], inside[0][2]
        if len(inside) > 1:
            prefer = 3825 if county in {"金門縣", "澎湖縣", "連江縣"} else 3826
            chosen = next((item for item in inside if item[0] == prefer), inside[0])
            return chosen[1], chosen[2]
        return None
    prefer = 3825 if county in {"金門縣", "澎湖縣", "連江縣"} else 3826
    chosen = next((item for item in options if item[0] == prefer), options[0])
    return chosen[1], chosen[2]


def to_wgs84(x: float, y: float, transformer) -> tuple[float, float] | None:
    if 118.0 <= x <= 122.2 and 21.7 <= y <= 26.5:
        return x, y
    if 118.0 <= y <= 122.2 and 21.7 <= x <= 26.5:
        return y, x
    if x > 1000 and y > 1000:
        lon, lat = transformer.transform(x, y)
        if 118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5:
            return lon, lat
        lon, lat = Transformer.from_crs(3825, 4326, always_xy=True).transform(x, y)
        if 118.0 <= lon <= 122.2 and 21.7 <= lat <= 26.5:
            return lon, lat
    return None


def geocode_hospitals(hospitals: list[dict], retrieved: str) -> dict:
    from shapely.geometry import Point

    counties, towns = load_admin_polygons()
    by_county: dict[str, list[dict]] = {}
    for rec in hospitals:
        by_county.setdefault(rec["county"], []).append(rec)
    stats = {"matched": 0, "quarantined": 0, "noDataset": [], "downloadFailed": [], "datasets": {}}
    door_dir = RAW / "doorplates"
    door_dir.mkdir(exist_ok=True)

    for county, records in by_county.items():
        nid = DOORPLATE_DATASETS.get(county)
        if not nid:
            stats["noDataset"].append(county)
            for rec in records:
                rec["coordQuality"] = "no_official_coordinate"
                rec["geocode"] = "此縣市沒有可用的官方門牌位置開放資料，保留地址供搜尋。"
            continue
        urls = dataset_csv_urls(nid)
        files = []
        quality_urls = quality_csv_urls(nid, urls)
        for i, url in enumerate(urls):
            low = url.lower()
            suffix = ".json" if "json" in low else ".xlsx" if low.endswith("xlsx") else ".csv"
            dest = door_dir / f"current-{nid}-{i}{suffix}"
            if dest.exists() and not doorplate_file_usable(dest):
                dest.unlink()
            if not dest.exists() or dest.stat().st_size < 200:
                ok, msg = download_doorplate(url, dest)
                if ok and not doorplate_file_usable(dest):
                    dest.unlink(missing_ok=True)
                    ok, msg = False, "downloaded file is a catalog, not doorplate points"
                if not ok and quality_urls.get(url):
                    log(f"  doorplate miss {county} {msg}; trying quality platform")
                    dest = dest.with_suffix(".csv")
                    ok, msg = download_doorplate(quality_urls[url], dest)
                    if ok and not doorplate_file_usable(dest):
                        dest.unlink(missing_ok=True)
                        ok, msg = False, "quality-platform file is a catalog, not doorplate points"
                if not ok:
                    log(f"  doorplate miss {county} {msg}")
                    continue
            files.append(dest)
        if not files:
            stats["downloadFailed"].append(county)
            for rec in records:
                rec["coordQuality"] = "no_official_coordinate"
                rec["geocode"] = "官方門牌資料這次未能下載，保留地址供搜尋，未補座標。"
            continue
        stats["datasets"][county] = {"datasetId": nid, "files": len(files)}
        wanted = []
        for rec in records:
            addr = match_address(rec.get("address") or "")
            town = town_of(rec.get("address") or "", county) or town_of(rec.get("town") or "", "")
            wanted.append((rec, addr, town.replace("台", "臺")))
        hits: dict[str, list[tuple[float, float, str]]] = {rec["id"]: [] for rec in records}
        county_poly = counties.get(county)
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
                log(f"  doorplate schema skip {path.name}: {header[:8]}")
                continue
            for row in rows:
                if len(row) <= max(cols.values()):
                    continue
                road = row[cols["road"]] if "road" in cols else ""
                area = row[cols["area"]] if "area" in cols else ""
                lane = row[cols["lane"]] if "lane" in cols else ""
                alley = row[cols["alley"]] if "alley" in cols else ""
                number = base_number(row[cols["number"]]) if "number" in cols else ""
                if "address" in cols and not road:
                    street = match_address(row[cols["address"]])
                    number = base_number(street)
                else:
                    street = match_address(f"{road}{area}{lane}{alley}{number}")
                if len(street) < 4:
                    continue
                candidates = []
                for rec, addr, want_town in wanted:
                    if street not in addr:
                        continue
                    # Reject a shorter number that is only a prefix of the hospital number.
                    if number and number[:-1] and re.search(re.escape(number[:-1]) + r"\d", addr):
                        continue
                    candidates.append((rec, want_town))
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
                for rec, want_town in candidates:
                    town_poly = towns.get((county, want_town)) if want_town else None
                    if town_poly is not None and not town_poly.buffer(0.003).contains(Point(point[0], point[1])):
                        continue
                    hits[rec["id"]].append((point[0], point[1], street))
        for rec in records:
            found = hits.get(rec["id"]) or []
            if not found:
                rec["coordQuality"] = "no_official_coordinate"
                rec["geocode"] = "地址未能與官方門牌位置資料精確比對，保留地址供搜尋。"
                continue
            # Cluster coordinates within 40 m.
            clusters = []
            for lon, lat, street in found:
                placed = False
                for cluster in clusters:
                    if abs(cluster[0] - lon) < 0.0004 and abs(cluster[1] - lat) < 0.0004:
                        cluster[2] += 1
                        placed = True
                        break
                if not placed:
                    clusters.append([lon, lat, 1, street])
            if len(clusters) > 1:
                rec["coordQuality"] = "geocode_ambiguous"
                rec["geocode"] = "同一地址比對到距離過遠的多個官方門牌點，已隔離，不標在地圖上。"
                rec["lon"] = clusters[0][0]
                rec["lat"] = clusters[0][1]
                stats["quarantined"] += 1
                continue
            rec["lon"], rec["lat"] = clusters[0][0], clusters[0][1]
            rec["coordQuality"] = "doorplate_exact"
            rec["geocode"] = (
                f"以官方門牌位置資料精確比對：{clusters[0][3]}。資料集 {nid}。"
                "比對時只統一全形與國字數字寫法，並確認點位落在醫院所在縣市與鄉鎮市區。"
                "金門、澎湖門牌依點位所在縣市選用 TWD97 二度分帶，不改寫原始座標。"
            )
            stats["matched"] += 1
    log(f"  hospital geocode matched {stats['matched']} quarantined {stats['quarantined']}")
    return stats


def build_hospitals(retrieved: str) -> tuple[list[dict], list[dict], dict]:
    pdf = RAW / "emergency-hospitals.pdf"
    ods = RAW / "mohw-orgs.ods"
    hospitals = parse_hospital_pdf(pdf) if pdf.exists() else []
    orgs = parse_mohw_orgs(ods) if ods.exists() else []
    log(f"  hospital list {len(hospitals)}; mohw orgs {len(orgs)}")
    src = source_meta(
        "mohw-emergency-1150429",
        "衛生福利部",
        HOSPITAL_LIST_URL,
        retrieved,
        "急救責任醫院分區名單（更新日期 115/4/29）",
    )
    records = []
    unmatched_names = []
    for i, item in enumerate(hospitals, start=1):
        org = match_org(item, orgs) if orgs else None
        if not org or (isinstance(org, dict) and org.get("ambiguous")):
            org = match_org(item, load_nhi_orgs()) or org
        partial = bool(isinstance(org, dict) and org.get("partial"))
        rec = {
            "id": f"hosp-{i}",
            "name": item["name"],
            "county": item["county"],
            "address": "",
            "phone": "",
            "hazards": item["grade"],
            "hours": item["region"],
            "sourceId": "mohw-emergency-1150429",
            "source": src,
            "coordQuality": "no_official_coordinate",
            "lon": None,
            "lat": None,
        }
        if isinstance(org, dict) and org.get("ambiguous"):
            unmatched_names.append(item["name"] + "（名稱比對不唯一）")
            rec["geocode"] = "醫院名稱對到多筆衛福部機構資料，未採用地址座標。"
        elif org and partial:
            unmatched_names.append(item["name"] + "（名稱只對到相近機構）")
            rec["geocode"] = "醫院名稱只對到相近的官方機構名稱，未採用該地址或座標。"
            rec["coordQuality"] = "name_match_low_confidence"
        elif org:
            rec["address"] = org.get("address") or ""
            rec["phone"] = org.get("phone") or ""
            rec["town"] = town_of(rec["address"], item["county"])
            rec["placement"] = org.get("code") or ""
        else:
            unmatched_names.append(item["name"])
            rec["geocode"] = "急救責任醫院名單沒有座標，且未能對到衛福部機構地址。"
        records.append(rec)
    geocode_targets = [rec for rec in records if rec.get("coordQuality") != "name_match_low_confidence"]
    geo_stats = geocode_hospitals(geocode_targets, retrieved)
    kept, bad = [], []
    for rec in records:
        if rec.get("coordQuality") == "geocode_ambiguous":
            bad.append(rec)
            held = dict(rec)
            held["lon"] = None
            held["lat"] = None
            kept.append(held)
        else:
            kept.append(rec)
    geo_stats["listCount"] = len(hospitals)
    geo_stats["officialNumberedRows"] = hospitals[0]["officialRows"] if hospitals else 0
    geo_stats["unmatchedNames"] = unmatched_names
    geo_stats["withAddress"] = sum(1 for rec in kept if rec.get("address"))
    geo_stats["withPoint"] = sum(1 for rec in kept if rec.get("lon") is not None)
    return kept, bad, geo_stats


def _archive_has_code(dest: Path, code: str) -> bool:
    if not code:
        return any(dest.rglob("*.shp"))
    return any(code in str(path) for path in dest.rglob("*.shp"))


def extract_archive(archive: Path, dest: Path, code: str = "") -> None:
    dest.mkdir(parents=True, exist_ok=True)
    if archive.suffix.lower() == ".zip":
        with zipfile.ZipFile(archive) as zf:
            zf.extractall(dest)
        if not _archive_has_code(dest, code):
            raise RuntimeError(f"{archive.name} 解壓後找不到 {code} 的範圍圖")
        return
    errors = []
    if shutil.which("unar"):
        proc = subprocess.run(["unar", "-f", "-o", str(dest), str(archive)], capture_output=True, text=True)
        if proc.returncode == 0 and _archive_has_code(dest, code):
            return
        errors.append((proc.stderr or proc.stdout or "unar failed").strip().splitlines()[-1:])
        shutil.rmtree(dest)
        dest.mkdir(parents=True, exist_ok=True)
    # unar can reject some official RAR5 files, or extract a different archive's contents.
    if archive.suffix.lower() == ".rar" and shutil.which("unrar"):
        proc = subprocess.run(["unrar", "x", "-o+", str(archive), str(dest) + "/"], capture_output=True, text=True)
        if proc.returncode == 0 and _archive_has_code(dest, code):
            return
        errors.append((proc.stderr or proc.stdout or "unrar failed").strip().splitlines()[-1:])
        shutil.rmtree(dest)
        dest.mkdir(parents=True, exist_ok=True)
    if shutil.which("7z"):
        proc = subprocess.run(["7z", "x", "-y", f"-o{dest}", str(archive)], capture_output=True, text=True)
        if proc.returncode == 0 and _archive_has_code(dest, code):
            return
        errors.append("7z failed")
    raise RuntimeError(f"{archive.name} 解壓失敗：{errors}")


def meridian_epsg(folder: Path) -> int:
    text = ""
    for path in folder.rglob("*"):
        if path.suffix.lower() == ".prj" or path.name == "坐標系統.txt":
            raw = path.read_bytes()
            for enc in ("utf-8", "cp950"):
                try:
                    text += raw.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
    if "119" in text and "121" not in text:
        return 3825
    return 3826


def build_faults(retrieved: str) -> dict:
    catalog = RAW / "fault-catalog.csv"
    features = []
    notes = []
    if not catalog.exists():
        return {"count": 0, "notes": ["斷層敏感區目錄未能下載"]}
    rows = list(csv.DictReader(catalog.read_text(encoding="utf-8-sig").splitlines()))
    fault_dir = RAW / "faults"
    for row in rows:
        if row.get("地質敏感區類型") != "活動斷層地質敏感區":
            continue
        code = row.get("地質敏感區編號") or ""
        url = (row.get("下載連結") or "").strip()
        if not url.startswith("http"):
            notes.append(f"{code} {row.get('地質敏感區名稱')} 目錄未提供下載連結，未納入。")
            continue
        archive = fault_dir / f"{code}.{url.rsplit('.', 1)[-1]}"
        if not archive.exists():
            notes.append(f"{code} 下載失敗")
            continue
        dest = WORK / "faults" / code
        if dest.exists():
            shutil.rmtree(dest)
        try:
            extract_archive(archive, dest, code)
        except Exception as exc:
            notes.append(f"{code} 解壓失敗：{exc}")
            continue
        shps = [p for p in dest.rglob("*.shp") if "範圍" in p.name or "敏感" in p.name]
        if not shps:
            shps = list(dest.rglob("*.shp"))
        polygon_shp = None
        for shp in shps:
            info = subprocess.run(["ogrinfo", "-so", "-al", str(shp)], capture_output=True, text=True)
            if "Polygon" in info.stdout:
                polygon_shp = shp
                break
        if not polygon_shp:
            notes.append(f"{code} 檔案裡沒有敏感區多邊形，未把斷層線當成範圍。")
            continue
        epsg = meridian_epsg(polygon_shp.parent)
        geojson = WORK / "faults" / f"{code}.geojson"
        subprocess.run([
            "ogr2ogr", "-f", "GeoJSON", "-t_srs", "EPSG:4326", "-s_srs", f"EPSG:{epsg}",
            str(geojson), str(polygon_shp),
        ], check=True, capture_output=True)
        data = json.loads(geojson.read_text(encoding="utf-8"))
        geoms = []
        for feat in data.get("features") or []:
            if feat.get("geometry"):
                geoms.append(shape(feat["geometry"]))
        if not geoms:
            notes.append(f"{code} 轉換後沒有幾何")
            continue
        merged = unary_union(geoms).simplify(0.00008, preserve_topology=True)
        features.append({
            "type": "Feature",
            "properties": {
                "id": code,
                "name": row.get("地質敏感區名稱"),
                "announced": row.get("公告日期"),
                "docNo": row.get("文號"),
                "kind": "活動斷層地質敏感區",
                "note": "這是地質敏感區範圍，不是斷層線本身。",
                "sourceUrl": url,
                "retrievedAt": retrieved,
            },
            "geometry": mapping(merged),
        })
    out_dir = OUT / "optional"
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / "fault-zones.geojson"
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Also place a copy next to other data files so the existing data root can serve it.
    shutil.copy2(path, OUT / "fault-zones.geojson")
    log(f"  fault zones {len(features)} bytes {path.stat().st_size}")
    return {"count": len(features), "bytes": path.stat().st_size, "notes": notes, "catalogCount": 23}


def build_extra_layers(retrieved: str) -> dict:
    WORK.mkdir(parents=True, exist_ok=True)
    report = fetch_extra(retrieved)
    assembly, assembly_bad, shelter, shelter_bad = build_nuclear(retrieved)
    epz = build_epz(retrieved)
    hospitals, hospital_bad, hospital_stats = build_hospitals(retrieved)
    faults = build_faults(retrieved)
    return {
        "fetch": report,
        "assembly": assembly,
        "assemblyBad": assembly_bad,
        "shelter": shelter,
        "shelterBad": shelter_bad,
        "epz": epz,
        "hospitals": hospitals,
        "hospitalBad": hospital_bad,
        "hospitalStats": hospital_stats,
        "faults": faults,
    }
