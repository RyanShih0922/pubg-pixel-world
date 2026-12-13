#!/bin/bash
cd "$(dirname "$0")"

echo "========================================"
echo "  PUBGM Pixel World — Mac 監控配對"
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

node monitor/mac.mjs
