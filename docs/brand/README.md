# 島形圖記

DaiOne 的島形圖記由本庫資料產生，沒有使用第三方圖檔。

來源是內政部國土測繪中心鄉鎮市區界線裡的縣市界，資料集 7442，建置後成為 `app/public/data/boundary-county.geojson`。`pipeline/make_island.py` 把本島縣市合併並簡化，澎湖縣、金門縣、連江縣則以小記號放在本島西側與西北側，方便在圖示上看見。

產出：

- `app/src/island-mark.json`：畫面與圖示使用的路徑
- `docs/brand/taiwan-silhouette.geojson`：簡化後的輪廓，方便核對

重新產生：

```bash
python3 pipeline/make_island.py
```

這份輪廓只供識別，不是測量成果。
