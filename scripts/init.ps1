# IP Scanner — 初始化腳本 (Windows PowerShell)
$ErrorActionPreference = "Stop"

function Info  { param($msg) Write-Host "[✓] $msg" -ForegroundColor Green  }
function Warn  { param($msg) Write-Host "[!] $msg" -ForegroundColor Yellow }
function Err   { param($msg) Write-Host "[✗] $msg" -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "   IP Scanner — 初始化腳本 (Windows)" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# ── 1. 檢查 Node.js ──────────────────────────────────────────────────────────
try {
  $nodeVer = node --version
  Info "Node.js $nodeVer"
} catch {
  Err "未安裝 Node.js，請先至 https://nodejs.org 安裝 Node.js 18+"
}

# ── 2. 建立 .env ─────────────────────────────────────────────────────────────
if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Warn ".env 已建立，請用記事本編輯後重新執行此腳本："
  Warn "  notepad .env"
  exit 0
}
Info ".env 已存在"

# ── 3. 安裝依賴 ──────────────────────────────────────────────────────────────
Info "安裝 npm 依賴..."
npm install

# ── 4. 建立資料表 ─────────────────────────────────────────────────────────────
Info "建立/更新資料表..."
npm run db:push

# ── 5. 建置 ──────────────────────────────────────────────────────────────────
Info "建置 Nuxt..."
npm run build:nuxt

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Info "初始化完成！"
Write-Host ""
Write-Host "  開發模式:  npm run dev" -ForegroundColor White
Write-Host "  正式啟動:  node .output/server/index.mjs" -ForegroundColor White
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""
