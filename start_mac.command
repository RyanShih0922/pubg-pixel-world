#!/bin/bash
cd "$(dirname "$0")"

echo "========================================"
echo "  PUBGM Pixel World — Mac 一鍵啟動"
echo "========================================"
echo ""

# Ensure common Homebrew / nvm / standard Node paths are in PATH
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "[錯誤] 未偵測到 Node.js。"
  echo "請先安裝 Node.js LTS：https://nodejs.org/"
  echo "安裝完成後，再重新雙擊此檔案。"
  echo ""
  read -p "按 Enter 鍵關閉視窗..."
  exit 1
fi

echo "Node: $(node -v)"
echo ""

# 自動檢查更新（用 Git 下載的版本才會生效；沒網路或沒 Git 就跳過）
if command -v git >/dev/null 2>&1 && [ -d .git ]; then
  echo "檢查程式更新中..."
  OLD_HEAD=$(git rev-parse HEAD 2>/dev/null)
  if git pull --ff-only; then
    if ! git diff --quiet "$OLD_HEAD" HEAD -- package.json package-lock.json 2>/dev/null; then
      echo "偵測到套件更新，正在重新安裝（npm install）..."
      npm install
    fi
  else
    echo "[提示] 無法取得更新（可能沒有網路），先使用目前版本。"
  fi
  echo ""
fi

if [ ! -d "node_modules" ]; then
  echo "第一次使用，正在安裝依賴（npm install）..."
  npm install
  if [ $? -ne 0 ]; then
    echo "[錯誤] npm install 失敗。"
    read -p "按 Enter 鍵關閉視窗..."
    exit 1
  fi
  echo ""
fi

echo "啟動中..."
echo "  Overlay: http://127.0.0.1:3000/overlay"
echo ""
echo "請保持此視窗開啟。關閉視窗 = 停止服務。"
echo "詳細直播設定請看：使用教學.txt"
echo ""

(sleep 2 && open "http://127.0.0.1:3000/overlay") &
npm run dev

echo ""
echo "服務已結束。"
read -p "按 Enter 鍵關閉視窗..."
