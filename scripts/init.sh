#!/usr/bin/env bash
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

info()  { echo -e "${GREEN}[✓]${NC} $1"; }
warn()  { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; exit 1; }

echo ""
echo "======================================"
echo "   IP Scanner — 初始化腳本 (Linux)"
echo "======================================"
echo ""

# ── 1. 檢查 Node.js ──────────────────────────────────────────────────────────
info "檢查 Node.js..."
node_ver=$(node --version 2>/dev/null) || error "未安裝 Node.js，請先安裝 Node.js 18+"
info "Node.js $node_ver"

# ── 2. 建立 .env ─────────────────────────────────────────────────────────────
if [ ! -f .env ]; then
  cp .env.example .env
  warn ".env 已建立，請編輯後重新執行此腳本"
  warn "  nano .env"
  exit 0
fi
info ".env 已存在"

# ── 3. 讀取 DATABASE_URL ─────────────────────────────────────────────────────
source .env
DB_URL="${DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/ipscanner}"
DB_NAME=$(echo "$DB_URL" | sed 's/.*\///')

# ── 4. 建立資料庫（若不存在）────────────────────────────────────────────────
info "檢查資料庫 '$DB_NAME'..."
if psql "$DB_URL" -c '\q' 2>/dev/null; then
  info "資料庫連線成功"
else
  warn "資料庫不存在，嘗試建立..."
  createdb "$DB_NAME" 2>/dev/null || warn "建立失敗，請手動建立資料庫"
fi

# ── 5. 安裝依賴 ──────────────────────────────────────────────────────────────
info "安裝 npm 依賴..."
npm install

# ── 6. 建立資料表 ─────────────────────────────────────────────────────────────
info "建立/更新資料表..."
npm run db:push

# ── 7. 建置 Nuxt ─────────────────────────────────────────────────────────────
info "建置 Nuxt..."
npm run build:nuxt

echo ""
echo "======================================"
info "初始化完成！"
echo ""
echo "  啟動（直接）:  ./scripts/start.sh"
echo "  啟動（PM2）:   ./scripts/start-pm2.sh"
echo "======================================"
echo ""
