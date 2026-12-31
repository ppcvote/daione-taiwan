# DaiOne 厝邊平安

DaiOne is an offline-first disaster-preparedness and civil-defense reference for Taiwan. The tagline is 「厝邊平安」. This is not an official government app, and it does not replace official alerts or instructions.

After the first download, a phone can look up nearby shelters, search places, read cited official excerpts, and keep a household checklist without a network.

Traditional Chinese documentation is in [README.md](README.md).

## Demo

A hosted demo exists, but it is not a public service. This repository does not publish that address. Build the data and the app locally.

## License

- Original code and documentation: [MIT](LICENSE)
- Official open data: [Taiwan Open Government Data License, version 1](LICENSE-DATA.md). Keep the agency, dataset name, and source URL.
- Official handbook PDFs and excerpts: licensing is still marked for verification and is not covered by MIT. See [LICENSE-DATA.md](LICENSE-DATA.md).

## What downloads first

Guides, alert meanings, and the kit checklist ship in the app shell, so they are readable before any data pack arrives.

On a first visit the app asks the browser to persist storage, shows a short notice, and starts a small first pack:

- county boundary
- air-raid shelters, evacuation shelters, and AEDs for one county

The county comes from geolocation when the user grants it. Otherwise the app shows a large county picker. If the county is still unknown, the fallback pack is nationwide air-raid shelters and evacuation shelters only, in the compact encoding.

After the first pack, the app downloads the rest of the nationwide core. Fault zones, CPC gas stations, and the 650 mm flood layer stay optional.

Downloads resume at file level. Each pack file is checked against the SHA-256 in `manifest.json`. Save-Data, a metered hint, or a 2G connection asks before starting.

Point layers use columnar JSON. Coordinates are multiplied by 1,000,000, rounded, and delta-encoded. Files are gzip-compressed with a fixed timestamp so a rebuild can be compared. Pack files use the `.pgz` suffix so a static host does not treat them as `Content-Encoding: gzip` and inflate them before the hash check.

## Build the data

Built bundles are not stored in Git. The uncompressed core, handbooks, and publish copies are larger than 50 MB, and the raw download cache is larger still. Rebuild locally and compare the SHA-256 values in the generated manifest. A later GitHub Release can attach a verified bundle together with that hash list.

You need Python 3, GDAL (`ogr2ogr`), `pyproj`, `shapely`, `numpy`, and `pdftotext`.

```bash
python3 pipeline/build.py
python3 pipeline/verify_packs.py
```

The pipeline writes uncompressed source files to `app/public/data/` and compact packs under `app/public/data/packs/`. Those directories are gitignored. Raw downloads stay in `pipeline/raw/`, which is also gitignored.

Keelung, Yilan, Nantou, Pingtung, and Taitung air-raid lists are kept as official snapshots in `pipeline/snapshots/airraid/`, with source URL, retrieval time, license, and SHA-256. Yunlin County and Chiayi County air-raid lists were not available in the current build.

## Build the app

Build the data first. Without it, the map and search have no offline records.

```bash
cd app
npm install
npm test
npm run build
npm run preview
```

The interface source language is Traditional Chinese. Other languages are reserved and are not shipped until reviewed.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md) for translation, content review, field verification, data-gap reports, and reproducible builds. The translation board is [docs/TRANSLATION-BOARD.md](docs/TRANSLATION-BOARD.md). Guide cards in Markdown are under [docs/guides/](docs/guides/index.md). Public corrections are in [CORRECTIONS.md](CORRECTIONS.md). Report security issues through [SECURITY.md](SECURITY.md). Do not add military deployments or sensitive facility details; see [RED-LINES.md](RED-LINES.md).

## Limits

- Not an official alert channel
- No military deployments or sensitive facility details
- Yunlin County and Chiayi County air-raid lists were not available in the current build
- Walking times in the evaluation are straight-line estimates, not routes
- The evaluation numbers come from a seeded simulation, not a survey
