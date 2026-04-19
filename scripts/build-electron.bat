@echo off
chcp 65001 >nul
title IP Scanner - Electron 打包

echo.
echo ======================================
echo    IP Scanner - Electron 打包腳本
echo ======================================
echo.

echo [1/3] 建置 Nuxt...
call npm run build:nuxt
if %errorlevel% neq 0 ( echo [X] Nuxt 建置失敗 & pause & exit /b 1 )

echo.
echo [2/3] 編譯 Electron TypeScript...
call npm run build:electron
if %errorlevel% neq 0 ( echo [X] TypeScript 編譯失敗 & pause & exit /b 1 )

echo.
echo [3/3] 打包安裝檔...
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
call npx electron-builder
if %errorlevel% neq 0 ( echo [X] 打包失敗 & pause & exit /b 1 )

echo.
echo ======================================
echo    完成！安裝檔位於 dist-app\
echo ======================================
echo.

explorer dist-app
pause
