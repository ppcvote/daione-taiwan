# DaiOne 資料說明

DaiOne 的離線資料由 `pipeline/build.py` 從官方來源重建。建好的資料包不放進 Git。

## 會用到的官方資料

- 避難收容處所、防空避難、AED、消防、警察、急救責任醫院
- 核安集結點、核安收容處所、核安計畫區村里
- 車站、地標、配售站、供水站
- 行政區界、土石流、大規模崩塌、淹水潛勢
- 選用：活動斷層地質敏感區、中油加油站、淹水 650 毫米

來源機關、資料集編號、取得時間與授權寫在建置後的 `manifest.json` 與 `sources.json`。授權說明見 [LICENSE-DATA.md](https://github.com/ppcvote/daione-taiwan/blob/main/LICENSE-DATA.md)。

## 使用限制

- 這不是官方警報
- 沒有官方座標的點只供搜尋，不補點
- 雲林縣與嘉義縣防空清冊目前仍是已知缺口
- 淹水潛勢不得作為土地使用管制依據
- 不收錄軍事部署與敏感設施，見 RED-LINES.md

島形圖記由本庫的縣市界資料簡化產生，見 `docs/brand/taiwan-silhouette.geojson`。
