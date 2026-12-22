@echo off
chcp 65001 >nul
title SpeakSync - Dang khoi chay...
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
    echo [LOI] Khong tim thay Node.js! Vui long cai dat Node.js tai https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [THONG BAO] Chua co node_modules, dang cai dat thu vien...
    call npm install
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien that bai!
        pause
        exit /b 1
    )
)

echo [SpeakSync] Dang khoi chay ung dung va mo trinh duyet...
echo Nhan Ctrl+C de dung server.
echo.
call npm run dev -- --open

if errorlevel 1 (
    echo.
    echo [LOI] Khong the khoi chay Vite dev server.
    pause
)
