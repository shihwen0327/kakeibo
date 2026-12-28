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

底部四個分頁各住著一隻小幫手（小か＝薪資、小お＝收支紀錄、小ち＝每月彙總、小ね＝資料，原創角色，`js/crew.js`）：點到哪個分頁那一隻就探出頭，其他的會隨機從畫面四個邊探頭；點畫面會轉頭看、點按鈕會跳過去幫你按，存檔、匯入時一起冒出來，打開明細頁、新增畫面時幫忙拉開、托起、拉下；點牠們會照 App 的數字說話，可以拖著玩、長按摸頭。牠們會照你的記帳習慣成長：等級、經驗值從資料算出來，升級解鎖配件；上個月的 CSV、這個月的薪資單逾期會打瞌睡，儲蓄率為負、同步失敗會擔心，做完就醒來道謝（「資料 → 小幫手的狀態」看得到）。可以在「資料 → 設定」關掉。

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
  - 用 [clasp](https://github.com/google/clasp) 的話：在 `apps-script/` 放一份 `.clasp.json`（`clasp clone-script <scriptId>` 產生，已在 `.gitignore`，不會進 repo），之後 `clasp push` 推程式碼、`clasp update-deployment <deploymentId>` 更新部署，網址一樣不變。

## 自動備份到 Drive

`Code.gs` 有 `backupMonthly()`：把整份資料存成跟 App「下載完整備份」一樣的 JSON（`wen-kakeibo-backup-YYYYMMDD.json`），放在 Drive「Wen 記帳／備份」，只保留最新 12 份（較舊的移到垃圾桶）。App「資料」頁也可以按「立即備份到 Drive」。

更新 `Code.gs` 後要做兩件事：

1. 上方函式選 **`setupBackup`** → 執行一次（第一次會要求「管理觸發條件」的權限）。會建立「每月 1 日凌晨 3 點」的觸發條件；重複執行不會建出第二個。
2. **部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署**。網址不變，App 不用重新設定；沒重新部署的話「立即備份到 Drive」會顯示舊版。

備份檔可以在 App「資料 → 從備份檔還原」選回來。

## iPhone App（不用 GitHub Pages 網址）

`ios/` 是用 [Capacitor](https://capacitorjs.com) 包好的 iPhone App：網頁版的檔案整份打包在 App 裡，打開不用連 GitHub Pages（資料一樣存在你的 Google 試算表）。網頁版照舊可以用。

**需要**：一台 Mac、[Xcode](https://apps.apple.com/app/xcode/id497799835)（App Store 免費）、[Node.js](https://nodejs.org)、Apple ID。

第一次：

1. 在 Mac 上 `git clone` 這個 repo，進到資料夾執行 `npm install`。
2. `npm run ios`：把網頁檔複製到 `www/`、同步到 `ios/`，並打開 Xcode。
3. Xcode 左邊點「App」專案 → TARGETS「App」→「Signing & Capabilities」：
   - Team 選你的 Apple ID（沒有的話按「Add Account…」登入）。
   - Bundle Identifier 改成你自己的，例如 `com.你的名字.kakeibo`（`app.wenkakeibo.ios` 只是預設值，可能已被別人用）。
4. iPhone 用線接上 Mac → 上方裝置選你的 iPhone → 按 ▶︎（Run）。第一次 iPhone 要到「設定 → 隱私權與安全性 → 開發者模式」打開，並在「設定 → 一般 → VPN 與裝置管理」信任你的開發者憑證。
5. App 裡第一次要重新輸入 Apps Script 網址和密碼（App 和 Safari 的資料分開存）。

- **免費 Apple ID**：裝在自己的 iPhone 上，7 天後要用 Xcode 再按一次 ▶︎ 才能繼續開。
- **Apple Developer Program（每年 99 美元）**：可以裝一年、用 TestFlight，或上架 App Store（Xcode → Product → Archive → Distribute App）。

之後更新：`git pull` 後執行 `npm run ios`，在 Xcode 按 ▶︎ 重新安裝（App 裡的程式不會自己更新）。

App 裡「下載備份」「匯出 CSV」改成分享面板，可以選「儲存到檔案」。圖示、啟動畫面（網頁版和 App 版）都用 `node scripts/make-icons.js` 重新產生。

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
package.json, capacitor.config.json   iPhone App 設定（Capacitor）
scripts/                   打包 App（build-www.mjs）、產生圖示和啟動畫面（make-icons.js）
ios/                       iPhone App 的 Xcode 專案
```
