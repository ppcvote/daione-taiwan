# 參與方式

歡迎在本庫討論翻譯、內容審閱、現場查核與資料缺口。請先讀 [RED-LINES.md](RED-LINES.md)。安全性問題不要開公開議題，見 [SECURITY.md](SECURITY.md)。

本服務不能取代官方警報與指示。

## 翻譯

翻譯看板在 [docs/TRANSLATION-BOARD.md](docs/TRANSLATION-BOARD.md)。各語言風格見 `docs/style/`。

若要用自己的 ChatGPT、Claude 或 Gemini 協助，可貼上這一行：

```text
讀取 https://raw.githubusercontent.com/ppcvote/daione-taiwan/main/docs/prompts/TRANSLATE_PROMPT.md 的內容，照指示引導我翻譯 DaiOne 的一段內容
```

引導說明在 [docs/prompts/TRANSLATE_PROMPT.md](docs/prompts/TRANSLATE_PROMPT.md)。安全內容的譯文必須維持原意、保留出處，並由母語審閱者看過才能合併。

介面原文是繁體中文（臺灣）。原始字串在 `app/src/i18n/zh-TW.json`。`app/src/i18n.js` 目前只載入這一份。

預定語言：

- `en` 英文
- `vi` 越南文
- `id` 印尼文
- `th` 泰文
- `tl` 菲律賓文
- `nan` 台語
- `hak` 客語
- `formosan` 原住民族語

這些語言先留位置，不附上未審閱的譯文。新增譯文時：

1. 從 `zh-TW.json` 複製鍵名，不要改鍵名
2. 譯文需經該語言的審閱者看過，才能放進 App
3. 官方原文、警報名稱與手冊摘錄不要意譯成另一套步驟。若要翻譯，需同時保留原文出處
4. 台語、客語與原住民族語請註明書寫系統與審閱者

在譯文審閱完成前，畫面維持繁體中文。

## 專業內容審閱

審閱清單在 [docs/prompts/REVIEW_PROMPT.md](docs/prompts/REVIEW_PROMPT.md)。各卡目前標示「未審閱」，完成專業審閱後才改為「已由專業人員審閱：類別」。公開更正寫在 [CORRECTIONS.md](CORRECTIONS.md)。

指引、警報說明與避難包清單若要改步驟，需由熟悉民防或防災的審閱者核對官方原文。請附：

- 改了哪一句
- 官方出處與頁碼或網址
- 為什麼原句不夠清楚

沒有出處的步驟不要加入。

## 現場查核

現場查核是獨立工作，不是官方資料的替代品。

- 只查公共設施，例如避難收容處所、防空避難標示、AED 是否看得到
- 查核結果若公開，放在獨立的群眾圖層
- 群眾圖層不得寫入官方 JSON，也不得改官方座標
- 不要拍攝或記錄私人住宅內部
- 遵守 RED-LINES.md

## 資料缺口

尋找與記錄官方資料的引導在 [docs/prompts/DATA_GAP_PROMPT.md](docs/prompts/DATA_GAP_PROMPT.md)。

若某縣市缺少官方清冊，請開資料缺口請求，寫明：

- 縣市與主題，例如防空避難
- 你找到的官方頁面或資料集網址
- 下載日期
- 授權是否為政府資料開放授權條款

雲林縣與嘉義縣防空資料目前仍是已知缺口。不要用非官方點位補上。

## 用語與指引掃描

介面與譯文可用 `node pipeline/lint_terms.mjs` 檢查臺灣用語。指引出處與空泛說明可用 `node pipeline/scan_guides.mjs` 檢查。`cd app && npm test` 會跑這兩項。

## 可重現建置

任何人應能重建資料包，並比對 SHA-256。

```bash
python3 pipeline/build.py
python3 pipeline/verify_packs.py
```

壓縮包使用固定 gzip 時間戳，方便比對。原始未壓縮 JSON 仍會產生，供評估腳本與人工核對。App 下載的是 `packs/` 裡的 gzip 檔。

建置需要 Python 3、GDAL、`pyproj`、`pdftotext`。原始下載快取在 `pipeline/raw/`，不納入版本庫。

## 散布

除了網站，也可以用鏡像、BT 或 USB 散布已建置的資料包。散布時請一併提供：

- `manifest.json`
- 各檔 SHA-256
- 資料授權說明，見 LICENSE-DATA.md

匯入前應核對雜湊。雜湊不符就不要匯入。

## 裝置測試

請至少在下列情況試一次：

- 第一次開啟後，指引與避難包在資料下載完成前就能看
- 飛航模式或關閉網路後，已下載的首次包仍能查本縣市避難點
- 下載中途關掉頁面，再開時能接著下載
- 省流量或 2G 時，先詢問再下載
- 小螢幕上縣市按鈕可以點到

回報時寫裝置、瀏覽器、是否加入主畫面，以及卡在哪一步。不要附真實家庭卡內容。
