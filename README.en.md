# DaiOne

The on-screen name is DaiOne. The tagline is 「厝邊平安」. The service URL stays the existing offline-prep address. This is not an official government app.

DaiOne is an offline-first disaster-preparedness reference for Taiwan. After the first download, a phone can look up nearby shelters, read cited official excerpts, and keep a household checklist without a network. It does not replace official alerts or instructions.

Traditional Chinese documentation is in [README.md](README.md).

## What downloads first

Guides, alert meanings, and the kit checklist ship in the app shell, so they are readable before any data pack arrives.

On a first visit the app asks the browser to persist storage, shows a short notice, and starts a small first pack:

- county boundary
- air-raid shelters, evacuation shelters, and AEDs for one county

The county comes from geolocation when the user grants it. Otherwise the app shows a large county picker. If the county is still unknown, the fallback pack is nationwide air-raid shelters and evacuation shelters only, in the compact encoding.

After the first pack, the app downloads the rest of the nationwide core. Fault zones, CPC gas stations, and the 650 mm flood layer stay optional.

Downloads resume at file level. Each pack file is checked against the SHA-256 in `manifest.json`. Save-Data, a metered hint, or a 2G connection asks before starting.

Point layers use columnar JSON. Coordinates are multiplied by 1,000,000, rounded, and delta-encoded. Files are gzip-compressed with a fixed timestamp so a rebuild can be compared. Pack files use the `.pgz` suffix so a static host does not treat them as `Content-Encoding: gzip` and inflate them before the hash check.

## Data

```bash
python3 pipeline/build.py
```

The pipeline writes uncompressed source files to `app/public/data/` and compact packs under `app/public/data/packs/`. Those directories are gitignored. Anyone can rebuild and compare the SHA-256 values listed in the manifest. See [CONTRIBUTING.md](CONTRIBUTING.md).

Official data stays under the Taiwan Open Government Data License, version 1. Code is offered under the MIT recommendation in [LICENSE](LICENSE). Handbook licensing is still marked for verification. See [LICENSE-DATA.md](LICENSE-DATA.md).

## App

```bash
cd app
npm install
npm test
npm run build
npm run preview
```

The interface source language is Traditional Chinese. Other languages are reserved and are not shipped until reviewed.

## Limits

- Not an official alert channel
- No military deployments or sensitive facility details. See [RED-LINES.md](RED-LINES.md)
- Yunlin County and Chiayi County air-raid lists were not available in the current build
- Walking times in the evaluation are straight-line estimates, not routes
