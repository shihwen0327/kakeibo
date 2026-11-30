# Wen 記帳

薪資單紀錄＋每日家計簿 CSV 留存（日常記帳仍用每日家計簿）。可加到 iPhone 主畫面使用。

- **App**：本 repo 根目錄，用 GitHub Pages 發佈
- **資料**：存在自己的 Google 試算表（Apps Script 連線），薪資單 PDF、CSV 原檔存在 Google Drive「Wen 記帳」資料夾
- **程式裡沒有任何個人資料或密碼**；密碼只存在 Apps Script 和手機瀏覽器

## 功能

| 分頁 | 內容 |
|---|---|
| 薪資 | 總覽（年收、每月圖表、各公司、每月提醒）／明細（清單、照薪資單逐項的表；跟上一份比、點項目看歷月走勢）／稅金（所得税試算、確定申告用數字、住民税、源泉徴収票對照） |
| 收支紀錄 | 每日家計簿匯入的紀錄，依月份瀏覽、搜尋 |
| 每月彙總 | 每月結餘與儲蓄率、依類別的每月合計 |
| 資料 | 匯入每日家計簿 CSV、刪除區間紀錄、匯出、完整備份／還原、立即備份到 Drive、儲存位置 |

沒送到 Google 試算表的修改會先存在手機（標題列顯示「N 筆待同步」），恢復網路後自動重送。

上傳薪資單、源泉徴収票 PDF 會自動讀取：只要 PDF 裡有文字，任何格式都依版面判讀（freee 給与明細另有專用讀法）。沒有文字的 PDF（掃描檔、Print to PDF 把字轉成線條）要手動輸入。

## 第一次設定

1. **Apps Script**
   1. 到 [script.google.com](https://script.google.com) 新增專案，把 `apps-script/Code.gs` 整個貼上。
   2. 專案設定 → 勾選「在編輯器中顯示 appsscript.json」，內容換成 `apps-script/appsscript.json`。
   3. 函式選 `setup` → 執行，第一次會要求授權。執行紀錄會印出**試算表網址**和**密碼**。
   4. 部署 → 新增部署作業 → 類型「網頁應用程式」，執行身分「我」、存取權「所有人」→ 部署，複製**網頁應用程式網址**（…/exec）。
2. **App**：打開 GitHub Pages 網址，填入上面的網址和密碼 →「連線」。
3. **資料**：選「匯入備份檔」，選 `wen-kakeibo-backup-….json`（不在 repo 裡，另外保存）。
4. iPhone Safari → 分享 →「加入主畫面」。

## 之後更新程式

- App：改完推到 `main`，GitHub Pages 自動更新（重新整理即可）。
- Apps Script：`Code.gs` 有改時，貼上新版 → 部署 → 管理部署作業 → 編輯 → 版本選「新版本」→ 部署（網址不變）。

## 自動備份到 Drive

`Code.gs` 有 `backupMonthly()`：把整份資料存成跟 App「下載完整備份」一樣的 JSON（`wen-kakeibo-backup-YYYYMMDD.json`），放在 Drive「Wen 記帳／備份」，只保留最新 12 份（較舊的移到垃圾桶）。App「資料」頁也可以按「立即備份到 Drive」。

更新 `Code.gs` 後要做兩件事：

1. 上方函式選 **`setupBackup`** → 執行一次（第一次會要求「管理觸發條件」的權限）。會建立「每月 1 日凌晨 3 點」的觸發條件；重複執行不會建出第二個。
2. **部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署**。網址不變，App 不用重新設定；沒重新部署的話「立即備份到 Drive」會顯示舊版。

備份檔可以在 App「資料 → 從備份檔還原」選回來。

## PDF 讀取規則

`js/parse.js`：`GENERIC` 依版面判讀任何有文字的薪資單（數字對到同列左邊或正上方的項目名稱，用「支給／控除／勤怠」標題分區），`parseGensen` 讀源泉徴収票。某家格式讀不準時，在 `PROFILES` 前面加一組專用 profile，其他不用動。

## 測試

```
node test/run.js
```

不需要安裝套件。測試資料全部是合成的（PDF 文字座標、公司名稱都是假的）。

## 檔案

```
index.html, style.css      畫面
js/parse.js                薪資單 PDF 讀取規則
js/core.js                 資料、儲存（Google 試算表／這台裝置）、CSV 匯入、稅金試算、備份
js/ui.js                   共用元件、圖表
js/salary.js               薪資頁
js/records.js              收支紀錄、每月彙總
js/data.js                 資料頁
js/main.js                 啟動、連線設定
vendor/                    pdf.js（Mozilla，Apache-2.0）
apps-script/               Google Apps Script 後端
sw.js, manifest.webmanifest, icons/   加到主畫面、離線快取
```
