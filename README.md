# PUBG 像素世界 — TikTok LIVE 直播掛件

在直播畫面下方顯示像素角色的 OBS 或 TikTok LIVE Studio 掛件。觀眾送禮解鎖角色，角色會自己走動、坐下、站立。

## 第一次安裝

1. 打開「終端機」（Terminal），輸入 `git --version`。如果跳出安裝「命令列工具」的視窗，按安裝，完成後再繼續。
2. 依序輸入以下兩行，每行按 Enter：

```bash
cd ~
git clone https://github.com/RyanShih0922/pubg-pixel-world.git
```

3. 會在家目錄下建立 `pubg-pixel-world` 資料夾。如果已經有同名的舊資料夾，clone 會失敗，請先改名或刪除。

## 開始使用

完整步驟請看 **[使用教學.txt](./使用教學.txt)**。

- Windows：雙擊 `start.bat`
- Mac：雙擊 `start_mac.command`（若無法開啟，請看教學檔的說明）

OBS 或 TikTok LIVE Studio 瀏覽器來源網址：`http://127.0.0.1:3000/overlay`，寬 1080、高 194。

## 自動更新

每次開啟時，程式會自動檢查更新。沒有網路時會直接使用目前版本。

## 功能

- 送禮解鎖角色
- 送禮觸發空投特效（門檻與開關可在直播控制頁面的「空投設定」調整）
- 勝利雕像與降落傘特效，可在直播控制頁面上直接開關
- 多個背景主題：Erangel、透明（無背景）
