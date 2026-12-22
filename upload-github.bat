@echo off
chcp 65001 >nul
title SpeakSync - Upload len GitHub
cd /d "%~dp0"

set "REPO_URL=https://github.com/FanWhoseTris/SpeakSync.git"

where git >nul 2>&1
if errorlevel 1 (
    echo [LOI] Khong tim thay Git! Vui long cai dat Git tai https://git-scm.com/
    pause
    exit /b 1
)

if not exist ".git" (
    echo [1/4] Khoi tao Git repository...
    git init -b main
    if errorlevel 1 (
        echo [LOI] Khong the khoi tao Git repo.
        pause
        exit /b 1
    )
) else (
    echo [1/4] Da co Git repository.
)

git remote get-url origin >nul 2>&1
if errorlevel 1 (
    echo [2/4] Them remote origin: %REPO_URL%
    git remote add origin "%REPO_URL%"
) else (
    echo [2/4] Cap nhat remote origin: %REPO_URL%
    git remote set-url origin "%REPO_URL%"
)

echo.
set "COMMIT_MSG="
set /p "COMMIT_MSG=Nhap commit message (Enter de dung mac dinh 'Update SpeakSync'): "
if "%COMMIT_MSG%"=="" set "COMMIT_MSG=Update SpeakSync"

echo.
echo [3/4] Dang stage va commit code...
git add .
git commit -m "%COMMIT_MSG%"
if errorlevel 1 (
    echo [THONG BAO] Khong co thay doi moi de commit, tiep tuc push...
)

echo.
echo [4/4] Dang push len nhanh main...
git push -u origin main
if errorlevel 1 (
    echo.
    echo [LOI] Push that bai! Kiem tra quyen truy cap GitHub hoac dong bo (pull) truoc neu repo da co commit.
    pause
    exit /b 1
)

echo.
echo [THANH CONG] Da upload code len %REPO_URL%
pause
