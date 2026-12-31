# 線上官方示警

DaiOne 在連線時顯示使用者所選縣市的現行官方示警。

## 來源

- 平台：國家災害防救科技中心「民生示警公開資料平台」
- 公開彙整：`https://alerts.ncdr.nat.gov.tw/JSONAtomFeed.ashx`
- 單筆原文：彙整資料裡的 CAP 連結，路徑在 `https://alerts.ncdr.nat.gov.tw/Capstorage/`
- 平台頁：`https://alerts.ncdr.nat.gov.tw/web`

2026-12-31 查核時，上述 JSON 彙整不必 API key，內容標示 `Public Domain`，並仍回傳當日示警。平台在 2026-01-30 與 2026-03-31 公告，會員介接改走 `webapi` 並需要 API key。分類查詢 `AlertType=33` 目前會回「請先登入會員。」本服務只用仍公開、免金鑰的彙整與 CAP 原文。

## 為什麼要同源代理

瀏覽器直接讀這個彙整時，回應沒有 `Access-Control-Allow-Origin`。App 的 CSP 也只允許 `connect-src 'self'`。所以由同源 `/api/alerts` 代抓官方資料，快取 60 秒。代理只允許上述官方網址，不快取、不記錄縣市、查詢字串或使用者位址。

畫面顯示官方 `description`、發布單位、發布時間，並連到 CAP 內的官方頁與示警平台。不改寫示警意思。取消或已過期的示警不列為現行示警。

首頁若還不知道縣市，會先請使用者選縣市，再列出該縣市的現行示警。官方彙整暫時失敗時，代理會再試一次；若先前已成功取得，就繼續提供上一份官方內容。

離線時顯示上次成功取得的內容，並標示取得時間，註明不是即時資料。
