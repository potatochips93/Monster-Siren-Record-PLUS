# MSRP — Monster Siren Record PLUS

一款專為《明日方舟》玩家打造的 **塞壬唱片（Monster Siren Records）＋ 日服特供曲** 桌面無損音樂播放器與高速下載工具。

A dedicated desktop lossless music player & downloader for **Arknights / Monster Siren Records** and **Yostar JP-exclusive releases**.

---

## 下載安裝 / Download

前往右側 [**Releases**](https://github.com/potatochips93/Monster-Siren-Record-PLUS/releases/latest) 下載最新版 Windows 程式（皆已內建 `ffmpeg` 與 `yt-dlp`，開箱即用）：

- **`MSRP-Setup-1.1.0.exe`**：標準安裝版（支援繁中／簡中／英／日／韓安裝精靈、自選安裝路徑、自動建立桌面與開始功能表捷徑）
- **`MSRP-1.1.0-Portable.7z`**：免安裝綠色版（解壓縮後直接執行 `MSRP\MSRP.exe`）

> 若初次開啟出現 Windows SmartScreen 藍色提示（因開源專案未購買商業程式碼簽章），點擊「其他資訊 → 仍要執行」即可。

---

## 核心特色 / Key Features

### 1. 極速無損下載與本機曲庫管理
- **多段並行加速下載**：採分段 Range 串流下載與自動重試，可自訂同時下載數（1–6 任務）。
- **最高音質無損封裝**：自動將官方母帶轉封裝為 **24-bit FLAC**，單次寫入高畫質專輯封面、完整中繼資料（標題／藝人／專輯／曲序）並同步保存 `.lrc` 動態歌詞。
- **智慧掃描相容舊曲庫**：指定既有下載資料夾立即生效免重啟，相容舊版下載器與含中括號、括號之特殊檔名。
- **伴奏版彈性管理**：支援下載時詢問是否跳過 Instrumental、一鍵隱藏伴奏曲目、以及設定頁一鍵批次刪除本機伴奏釋放空間。

### 2. 收錄日服特供曲（JP Exclusive）＋ 智慧六大分類
- **六大官方術語分類**：`ALL`、`幹員EP`、`曲譜`、`危機合約`（含舊危機合約 #0–#12 與新危機合約命名整理）、`創意模式`、`SP`。
- **日服特供曲整合**：內建收錄 Yostar 日本服 3–6 週年紀念專輯與阿米婭特別曲《今日をしるして》（標示 `JP` 徽章），支援自動抓取最高音質並裁切 1:1 封面嵌入 FLAC，同時支援背景探勘未來新週年日服曲目。
- **右鍵自訂與黑名單**：右鍵專輯可手動調整分類、加入自訂歌單，或將不想看到的專輯／特定曲目列入黑名單（可隨時於設定還原）。

### 3. 羅德島暗黑毛玻璃播放器 ＋ 桌面懸浮三行歌詞
- **自適應專輯牆**：類 Steam 收藏庫網格，支援滑桿即時縮放封面尺寸、視窗縮放 FLIP 流暢補間動畫、左鍵慣性拖動捲動與滑鼠側鍵前進／返回。
- **羅德島風格桌面懸浮歌詞**：獨立透明置頂視窗（冷啟動不打擾，開始播放時自動浮現），採明日方舟幹員 SD 預覽框斜線底紋與「`┌`」「`┘`」戰術括號造型；支援上中下三行捲動動畫、智慧防截斷字寬縮放、自訂透明度／字體大小、滑鼠點擊穿透鎖定，以及記憶視窗位置與尺寸。
- **播放體驗細節**：內建本地無損 HTTP Range 串流伺服器、淡入淡出暫停續播、後台自動接歌不靜音、跨專輯上下首歷史回溯、播畢自動隨機切換其他專輯（可獨立勾選分類池）、音量滾輪微調與自訂歌單。

### 4. 五服多語系介面 ＋ 尾端靜音無損修剪工具
- **五語系即時切換**：支援 **繁體中文 / 简体中文 / English / 日本語 / 한국어**（首次啟動自動偵測系統語系，曲名與歌詞維持官方原文），分類名稱對齊各伺服器遊戲內官方翻譯。
- **自訂介面與分類色彩**：內建暗黑毛玻璃 HSV 調色盤，可自由客製主介面強調色與五大分類標籤色。
- **尾端靜音清理工具（無損）**：針對早期 EP 因 MV 結尾 Logo 殘留的純靜音片段，提供兩段式「快速掃描 → 預覽勾選 → 保留 0.5 秒自然餘韻無損修剪」，完整保留無損音質、內嵌封面與標籤。

---

## 從原始碼建置 / Build from Source

需求環境：**Node.js 18+**（Windows x64）

```powershell
# 1. 安裝相依套件
npm install

# 2. 放入外部工具（本倉庫不包含大型執行檔）
#    請下載並放入 resources/bin/ 目錄下：
#    - resources/bin/ffmpeg.exe  (推薦 gyan.dev essentials 版本)
#    - resources/bin/yt-dlp.exe  (https://github.com/yt-dlp/yt-dlp/releases)

# 3. 開發模式啟動
npm run dev

# 4. 打包免安裝版 (release/win-unpacked) 或安裝檔 (release/MSRP-Setup-*.exe)
npm run build
npm run build:setup
```

---

## 免責聲明 / Disclaimer

本專案為非官方粉絲開發之開源工具，僅供個人音樂收藏與播放體驗優化使用。所有音樂、歌詞、封面美術與角色相關版權均歸 **鷹角網路（Hypergryph）／塞壬唱片（Monster Siren Records）／Yostar** 所有。

This is an unofficial, fan-made open-source project. All music, lyrics, artwork, and related assets belong to **Hypergryph**, **Monster Siren Records**, and **Yostar**.
