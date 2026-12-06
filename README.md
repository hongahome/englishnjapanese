# Shirley 的小水獺雙語 AI 口說私教（IELTS & 日文 N2）

一款專為台灣大二學生 Shirley 打造的溫柔「水獺奶茶奶油手帳風」雙語 AI 口說練習網頁 App，支援 iPhone Safari 單手直向操作、iPad 與桌面雙欄工作台。

## 核心功能

- **口說對練室（電視級雙語大字幕）**
  - **英語模式（美式發音）**：支援「雅思口說實戰（Part 1／Part 2 1+2 分鐘雙倒數題卡／Part 3／隨機考題）」附 Band 7.0+ 高分替換說法與四維度口說小結報告，以及「喜好主題自由聊（Taylor Swift、動漫人物繪畫、日本動漫、自由行旅遊、諮商心理日常、自訂話題）」。
  - **日文 N2 模式**：支援「親切禮貌體（です・ます）」與「同齡朋友常體（タメ口）」切換，內建「自由主題聊天」與「真實情境小劇場（下北澤咖啡廳點單、新宿車站問路、秋葉原動漫店找周邊、日本同好聊新番）」，並提供漢字平假名（`<ruby>`）與繁體中文翻譯一鍵開關。
  - **自然語音與雙模式收音**：後端整合 Gemini 自然人聲 TTS（內建瀏覽器語音備援）與四段語速調節（`0.8x / 0.9x / 1.0x / 1.15x`），收音支援即時語音辨識、AI 精準錄音轉寫以及「免持自動送出」通勤模式。
- **文法精修診斷室與跟讀練習**
  - 支援打字、語音唸出或從對話手帳一鍵「送去精修」，輸出「文法零錯誤修正版」、「更自然道地升級版」與「溫柔白話解析」，並內建「跟著唸一遍」逐詞比對回饋。
- **口袋好句本與跨裝置雲端同步**
  - 一鍵收藏高分替換說法與精修好句，支援清單瀏覽與通勤閃卡自動輪播；接上 Firebase Auth 與 Firestore 後即可跨 iPhone 與 iPad 同步紀錄（未設定 Firebase 時亦可於本機瀏覽器離線保存使用）。

## 本機開發啟動

1. 安裝相依套件（需 Node.js 22+）：
   ```bash
   npm install
   ```
2. 建立環境變數檔 `.env`（可由 `.env.example` 複製）：
   ```bash
   cp .env.example .env
   ```
   至少填入後端必備的 `GEMINI_API_KEY`（可於 [Google AI Studio](https://aistudio.google.com/apikey) 取得）。
3. 啟動開發伺服器（預設埠號 `3000`）：
   ```bash
   npm run dev
   ```

## 設定 Firebase 跨裝置雲端同步（選用）

若希望在 iPhone 與 iPad 之間同步對話、精修紀錄與口袋好句本：

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立專案，啟用 **Authentication（Google 登入）** 與 **Cloud Firestore**。
2. 將專案根目錄的 `firestore.rules` 部署至你的 Firestore，並在 Authentication 的 **Authorized domains** 加入你的正式網域。
3. 在 `.env` 填入 `VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` 等前端公開設定（或複製 `firebase-applet-config.example.json` 為 `firebase-applet-config.json`）。

> 本專案的 `.gitignore` 已自動排除 `.env*` 與 `firebase-applet-config.json`，推送至 GitHub 時不會外洩個人金鑰或專案設定。

## 從 GitHub 一鍵發佈到 Google Cloud Run

專案已內建針對 Cloud Run 最佳化的 `Dockerfile`（預設監聽 `PORT=8080`，附 `/api/health` 健康檢查）。把程式碼推送到 GitHub 後，依照以下 4 步即可擁有正式公開網址：

1. 前往 [Google Cloud Console → Cloud Run](https://console.cloud.google.com/run)，點選 **建立服務（Create service）**（若是第一次使用，系統會引導啟用 Cloud Run API）。
2. 選擇 **「從來源存放區持續部署（Continuously deploy from a repository）」** → 點選 **設定 Cloud Build** → 連結你的 GitHub 帳號並選取這個專案，建置類型選 **Dockerfile**（保留預設 `/Dockerfile`）。
3. 區域建議選 **asia-east1（台灣）**，驗證選 **「允許未經驗證的叫用（Allow unauthenticated invocations）」**（讓 Shirley 的手機直接開網址就能用）。
4. 展開下方 **容器、網路、安全性 → 變數與密鑰（Variables & Secrets）**，新增一組環境變數：
   - 名稱：`GEMINI_API_KEY`
   - 值：貼上你在 [Google AI Studio](https://aistudio.google.com/apikey) 申請的金鑰
   - 按下 **建立（Create）**，等約 2–3 分鐘建置完成就會拿到一個 `https://xxx.run.app` 的正式網址！

> **替代免費方案（免綁信用卡）**：也可在 [Render.com](https://render.com/) 建立 Web Service 連結同一個 GitHub 儲存庫，**Region 務必選擇 Oregon (US West)**（避免亞洲機房被 Gemini API 擋地區）、選擇 Docker 環境並填入 `GEMINI_API_KEY` 即可免費上線。

發佈後用 iPhone Safari 開啟網址並點選「分享 → **加入主畫面**」，即可像原生 App 一樣全螢幕使用。
