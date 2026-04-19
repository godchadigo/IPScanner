# IP Scanner — Electron 完整打包腳本 (Windows)
$ErrorActionPreference = "Stop"

function Info  { param($msg) Write-Host "[✓] $msg" -ForegroundColor Green  }
function Warn  { param($msg) Write-Host "[!] $msg" -ForegroundColor Yellow }
function Err   { param($msg) Write-Host "[✗] $msg" -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "   IP Scanner — Electron 打包腳本"    -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# ── 1. 建置 Nuxt（Nitro server）─────────────────────────────────────────────
Info "建置 Nuxt..."
npm run build:nuxt
if ($LASTEXITCODE -ne 0) { Err "Nuxt 建置失敗" }

# ── 2. 編譯 Electron TypeScript ──────────────────────────────────────────────
Info "編譯 Electron TypeScript..."
npm run build:electron
if ($LASTEXITCODE -ne 0) { Err "Electron TypeScript 編譯失敗" }

# ── 3. electron-builder 打包 ────────────────────────────────────────────────
Info "打包安裝檔（electron-builder）..."
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
npx electron-builder
if ($LASTEXITCODE -ne 0) { Err "electron-builder 打包失敗" }

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Info "打包完成！安裝檔位於 dist-app\"
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# 自動開啟輸出目錄
Start-Process explorer.exe -ArgumentList "dist-app"
