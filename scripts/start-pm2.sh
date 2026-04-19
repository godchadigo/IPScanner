#!/usr/bin/env bash
set -euo pipefail

# 確認 PM2 已安裝
if ! command -v pm2 &>/dev/null; then
  echo "安裝 PM2..."
  npm install -g pm2
fi

echo "[IP Scanner] 以 PM2 啟動..."
pm2 start ecosystem.config.cjs

pm2 save
echo "[IP Scanner] 已啟動，使用 'pm2 logs ip-scanner' 查看 log"
