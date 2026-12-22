# MSRP — Monster Siren Record PLUS

一款專為《明日方舟》玩家打造的 **塞壬唱片（Monster Siren Records）＋ 日服特供曲** 跨平台音樂播放器與下載工具，提供 **Windows 桌面無損版（Electron + React）** 與 **Android 原生手機版（Kotlin + Jetpack Compose）**。

A cross-platform music player & downloader for **Arknights / Monster Siren Records** and **Yostar JP-exclusive releases**, available for **Windows Desktop** and **Android**.

---

## 下載安裝 / Download

前往右側 [**Releases**](https://github.com/potatochips93/Monster-Siren-Record-PLUS/releases/latest) 下載最新版程式：

| 平台 / Platform | 檔案 / File | 說明 / Description | 大小 / Size |
| --- | --- | --- | --- |
| **Windows 安裝版** | `MSRP-Setup-1.1.0.exe` | 標準安裝精靈（五語系介面、自選路徑、自動建捷徑，內建 `ffmpeg` & `yt-dlp`） | ~117 MB |
| **Windows 免安裝版** | `MSRP-1.1.0-Portable.7z` | 綠色免安裝壓縮檔（解壓後直接執行 `MSRP\MSRP.exe`） | ~106 MB |
| **Android 手機版** | `MSRP-Android-1.1.0.apk` | Android 10+（API 29+）原生 App，R8 精簡打包 | ~6.0 MB |

> Windows 初次啟動若出現 SmartScreen 藍色提示（開源專案未購買商業程式碼簽章），點選「其他資訊 → 仍要執行」即可；Android 安裝時允許「安裝未知應用程式」即可。

---

## Windows 桌面版特色 / Desktop Features

### 1. 極速無損下載與本機曲庫管理
- **多段並行加速下載**：採分段 Range 串流下載與自動重試，可自訂同時下載數（1–6 任務）。
- **最高音質無損封裝**：自動將官方母帶轉封裝為 **24-bit FLAC**，單次寫入高畫質專輯封面、完整中繼資料（標題／藝人／專輯／曲序）並同步保存 `.lrc` 動態歌詞。
- **智慧掃描與伴奏管理**：更改下載資料夾即時生效免重啟；支援下載詢問是否跳過 Instrumental、一鍵隱藏伴奏、以及設定頁一鍵批次刪除本機伴奏。

### 2. 六大官方分類 ＋ 日服特供曲（JP Exclusive）
- **六大官方術語分類**：`ALL`、`幹員EP`、`曲譜`、`危機合約`（含舊危機合約 #0–#12 與新危機合約命名整理）、`創意模式`、`SP`。
- **日服特供曲整合**：內建收錄 Yostar 日本服 3–6 週年紀念專輯與阿米婭特別曲《今日をしるして》（標示 `JP` 徽章），支援最高音質下載、1:1 封面自動裁切嵌入 FLAC 與未來週年自動探勘。
- **右鍵自訂與黑名單**：右鍵專輯可調整分類、加入自訂歌單，或將專輯／特定曲目加入黑名單隱藏（可隨時於設定還原）。

### 3. 羅德島暗黑毛玻璃介面 ＋ 桌面懸浮三行歌詞
- **自適應專輯牆**：類 Steam 收藏庫網格，滑桿即時調整封面大小、視窗縮放 FLIP 流暢動畫、左鍵慣性拖曳與滑鼠側鍵前進／返回。
- **羅德島風格桌面懸浮歌詞**：獨立透明置頂視窗（冷啟動不打擾、播放時自動浮現、不搶輸入法焦點），採方舟幹員 SD 預覽框斜線底紋與「`┌`」「`┘`」戰術括號；支援三行捲動動畫、智慧防截斷字寬縮放、自訂透明度／字體大小、滑鼠穿透鎖定與尺寸位置記憶。
- **播放與維護細節**：本地無損 HTTP Range 串流、淡入淡出暫停續播、背景自動切歌不靜音、跨專輯上下首歷史回溯、播畢或尾曲下一首隨機換輯、五語系切換（繁中／簡中／英／日／韓）、自訂主題與分類色盤、以及 **尾端靜音無損修剪工具**（安全清除早期 EP 尾端 MV Logo 空白）。

---

## Android 原生手機版特色 / Android Features (`android/`)

以 **Kotlin + Jetpack Compose + Media3 ExoPlayer (HLS)** 原生打造，完整延續桌面版視覺與分類邏輯，針對手機觸控手感深度優化：

- **流暢手勢互動**：
  - 全螢幕播放器大封面與底部迷你播放列皆支援 **YouTube Music 手感左右滑動切歌**。
  - 全螢幕播放器與專輯詳情頁頂部皆支援 **跟手下拉收合**，無重複退場動畫。
  - 冷啟動首頁專輯牆具備 **每列三張錯開上滑補齊進場動畫**。
- **線上串流 ＋ 離線無損下載**：支援塞壬唱片官方音源與日服特供曲（匿名 Visitor ID + 純音訊 HLS 串流與離線下載合併）、背景播放通知列控制、上滑展開同步滾動歌詞頁。
- **與桌面版一致的完整生態**：同步支援六大官方分類與日服特供曲、跨專輯上下首歷史堆疊、單曲／尾曲下一首隨機換輯、左上角一鍵隨機開播、自訂歌單、黑名單管理、五語系介面與主題／分類調色盤。

---

## 專案結構與從原始碼建置 / Build from Source

```text
.
├── electron/     # Windows Electron 主行程、下載器、分類器、懸浮歌詞與靜音修剪模組
├── src/          # Windows React + Vite 前端介面與五語系字典
├── scripts/      # Windows 封裝後自動寫入圖示與 PE 屬性腳本
└── android/      # Android 原生 Kotlin + Jetpack Compose + Media3 專案
```

### Windows 桌面版（Node.js 18+）
```powershell
npm install
# 請自行下載 ffmpeg.exe (gyan.dev essentials) 與 yt-dlp.exe 放入 resources/bin/
npm run dev          # 開發模式啟動
npm run build        # 打包免安裝版 (release/win-unpacked)
npm run build:setup  # 打包安裝程式 (release/MSRP-Setup-*.exe)
```

### Android 手機版（JDK 17 + Android SDK）
```powershell
cd android
.\gradlew.bat assembleRelease
# 輸出位置：android/app/build/outputs/apk/release/app-release.apk
```

---

## 免責聲明 / Disclaimer

本專案為非官方粉絲開發之開源工具，僅供個人音樂收藏與播放體驗優化使用。所有音樂、歌詞、封面美術與角色相關版權均歸 **鷹角網路（Hypergryph）／塞壬唱片（Monster Siren Records）／Yostar** 所有。

This is an unofficial, fan-made open-source project. All music, lyrics, artwork, and related assets belong to **Hypergryph**, **Monster Siren Records**, and **Yostar**.
