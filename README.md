# 離線防災

離線優先的臺灣防災／民防知識庫。第一次連線下載資料後，可在沒有網路時查地圖、搜尋地點與閱讀官方手冊摘錄。

本服務不能取代官方警報與指示。

## 資料流程

需要 Python 3、GDAL（`ogr2ogr`）、`pyproj`、`pdftotext`。

```bash
python3 pipeline/build.py
```

腳本會從政府資料開放平臺所列官方來源下載資料；原始主機失敗時，改用同一資料集在 data.gov.tw 列出的品質平臺下載點，或其他同一機關的公開下載點，並把實際網址寫進紀錄。產出在 `app/public/data/`，含 SHA-256 清單，並同步複製到 `app/public/__cursor/assets/` 供發布使用。原始下載快取在 `pipeline/raw/`（不納入版本庫）。

## App

```bash
cd app
npm install
npm run build
npm run preview
```

技術：Vite、Preact、Workbox（vite-plugin-pwa）、IndexedDB、MapLibre GL、MiniSearch（中文以相鄰兩字斷詞）。

底圖使用內政部國土測繪中心行政區界線，不快取國土測繪中心 WMTS 圖磚。
