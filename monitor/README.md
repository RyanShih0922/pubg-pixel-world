# Pixel World 遠端唯讀監控

## 開發者設定

1. 在 https://supabase.com/dashboard 建立專用 project。使用預設的 Supabase 網域及已開啟的 Data API。從 Connect 找出 Project URL 中 https:// 與 .supabase.co 之間的 20 字元 Project Ref，從 Settings → API Keys 複製 sb_publishable_ 開頭的公開金鑰。不要使用 secret 或 service_role。
2. Authentication → Users → Add user 建立自己的 email/password 使用者，確認信箱已驗證，複製該使用者 UID。這是此專案的使用者，與管理 Supabase 網站的帳號分開。可在 Authentication 關閉開放註冊。
3. SQL Editor → New query，貼上 install.sql 執行一次。需要 pg_cron，若無法啟用，先在 Integrations → Cron 啟用再執行。請只在你管理的專用專案使用。
4. 在另一個查詢貼上 pair.sql，只在 SQL Editor 替換 YOUR_PROJECT_REF、sb_publishable_REPLACE、YOUR_AUTH_USER_UUID，保留單引號。stream01 是主播代號，每位主播使用不同英數代號。執行後只把結果 pairing_code 這一格私下交給對應主播。它可代表這個裝置寫入資料，不能登入讀取。不要放進 GitHub、聊天截圖或直播。再次執行同一代號會使舊碼失效。
5. 執行 verify.sql，確認無例外。測試交易自動回滾。這項測試涵蓋資料庫權限、帳號隔離和重送去重，實際 API 仍須測試。
6. 雙擊 monitor/index.html，用 Project Ref、publishable key 及第 2 步帳密登入。無需另裝網站，也不要在主播的電腦登入。登入憑證只存在頁面記憶體，過期後重新整理再登入。
7. 發布包含 server/index.ts、server/state/runtimeStore.ts、server/monitor.ts、Monitor-Setup.bat 和 monitor/ 的版本，請朋友下播後更新。不要提交個人設定、密碼或改填過的 SQL。

## 主播端（Windows）

安裝過 Node.js 的電腦更新後，關閉直播畫面分享，雙擊 Monitor-Setup.bat，貼上配對碼，核對目的地，閱讀資料說明後自願輸入 YES。之後照常雙擊 start.bat。設定保存在 Windows 使用者目錄的 .pixel-world-monitor 明文檔，請勿分享。換碼後重啟程式。停用時再雙擊 Monitor-Setup.bat 輸入 OFF，約 5 秒內停止，已在傳送的請求可能完成。

## 驗收與限制

- 啟動後約 5–10 秒確認後台顯示主播代號與最後同步時間。關閉主播程式後超過 30 秒應出現過期提醒。若空白，檢查 SQL、開發者 UID、上傳碼及程式視窗的同步訊息。測試用模擬禮物會略過。下一次有真實送禮時，對照 Admin 場次點數。
- 從啟用後的程式運行期間開始同步，即使直播開關為關閉也會同步。近期觀眾包含記憶體中的真實觀眾，最多 100 位，並非直播平台在線人數。門檻顯示已啟用規則中的場次條件，可能另有其他條件。送禮紀錄顯示計分當下所選角色，實際畫面請參考觀眾欄。暱稱可能重複。
- 每 5 秒透過 HTTPS 上傳狀態和最多 50 筆事件，後台每 5 秒查詢。中斷時只在記憶體保留最近 500 筆，溢出會丟棄最舊事件，關閉程式會失去未傳資料。無舊場次回填。只有事件可翻頁，狀態僅保留最新一份。七天按伺服器收到時間計算，每小時清理。請在 Supabase 查看用量和 Cron 執行紀錄。
- 立即撤銷並清除此主播雲端紀錄可在 SQL Editor 執行下列指令，請先確認代號。此操作會刪除該裝置所有歷史。
  `delete from pw_private.devices where device='stream01';`
- 本機驗證指令為 npm run typecheck 和 node --import tsx --test monitor/test.mjs。

## 主播端（Mac）

更新後照常雙擊 start_mac.command。首次啟動時貼入私人配對碼，按「下一步」，確認目的地後選「同意啟用」。按「略過」會記住選擇。逾時未操作則繼續啟動，下次再詢問。設定保存在家目錄，不會隨 Git 更新覆蓋。若需重新配對或停用，雙擊專案資料夾的 Monitor-Setup.command（或執行 npm run monitor:setup），按「停用」可移除配對碼。換碼後需重啟服務。
