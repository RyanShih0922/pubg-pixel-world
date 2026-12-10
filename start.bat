@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal EnableExtensions

echo ========================================
echo   PUBGM Pixel World — 一鍵啟動
echo ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo 未偵測到 Node.js，嘗試自動安裝 LTS...
  where winget >nul 2>nul
  if errorlevel 1 (
    echo [錯誤] 找不到 winget，無法自動安裝。
    echo 請手動安裝 Node.js 20 LTS：https://nodejs.org/
    echo 安裝後重新開啟此 bat。
    echo.
    pause
    exit /b 1
  )

  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  if errorlevel 1 (
    echo [錯誤] 自動安裝 Node.js 失敗。
    echo 請手動安裝：https://nodejs.org/
    echo.
    pause
    exit /b 1
  )

  rem 重新載入常見安裝路徑到本次 PATH
  if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
  if exist "%LocalAppData%\Programs\nodejs\node.exe" set "PATH=%LocalAppData%\Programs\nodejs;%PATH%"

  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo Node.js 已安裝，但目前視窗還讀不到。
    echo 請關閉此視窗後再雙擊一次 start.bat。
    echo.
    pause
    exit /b 0
  )
)

echo Node:
node -v
echo.

rem ===== 自動檢查更新（用 Git 下載的版本才會生效；沒網路或沒 Git 就跳過）=====
where git >nul 2>nul
if errorlevel 1 goto :skip_update
if not exist ".git\" goto :skip_update
echo 檢查程式更新中...
for /f "delims=" %%h in ('git rev-parse HEAD 2^>nul') do set "OLD_HEAD=%%h"
git pull --ff-only
if errorlevel 1 goto :update_failed
git diff --quiet %OLD_HEAD% HEAD -- package.json package-lock.json
if errorlevel 1 goto :reinstall
goto :skip_update
:update_failed
echo [提示] 無法取得更新（可能沒有網路），先使用目前版本。
goto :skip_update
:reinstall
echo 偵測到套件更新，正在重新安裝（npm install）...
call npm install
:skip_update
echo.

if not exist "node_modules\" (
  echo 第一次使用，正在安裝依賴（npm install）...
  call npm install
  if errorlevel 1 (
    echo [錯誤] npm install 失敗。
    pause
    exit /b 1
  )
  echo.
)

echo 啟動中...
echo   Overlay: http://127.0.0.1:3000/overlay
echo.
echo 請保持此視窗開啟。關閉視窗 = 停止服務。
echo 詳細直播設定請看：使用教學.txt
echo.

start "" "http://127.0.0.1:3000/overlay"
call npm run dev

echo.
echo 服務已結束。
pause
