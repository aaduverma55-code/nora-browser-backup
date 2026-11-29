@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ============================================================
echo    NORA BROWSER - 1-CLICK SAFE BACKUP ^& GITHUB UPLOAD
echo ============================================================
echo.

REM 1. Update local read-only safety snapshot (non-destructive, never deletes files)
echo [1/4] Updating local safety copy in _SAFE_SNAPSHOT...
if exist "_SAFE_SNAPSHOT" (
    attrib -R "_SAFE_SNAPSHOT\*.*" /S >nul 2>&1
)
robocopy "." "_SAFE_SNAPSHOT" /E /XD "node_modules" "dist" "pendrive-store" ".git" "_SAFE_SNAPSHOT" ".build-tmp" /XF "*.log" /R:1 /W:1 /NFL /NDL /NJH /NJS >nul
if exist "_SAFE_SNAPSHOT" (
    attrib +R "_SAFE_SNAPSHOT\*.*" /S >nul 2>&1
)
echo [OK] Local safety copy updated in E:\nora brower\_SAFE_SNAPSHOT
echo.

REM 2. Verify Git is available
where git >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Git is not installed on this PC.
    echo Local backup in _SAFE_SNAPSHOT is complete, lekin GitHub upload ke liye Git install karein.
    pause
    exit /b 1
)

REM 3. Initialize Git repo safely if not initialized yet
if not exist ".git" (
    echo [2/4] Initializing Git repository...
    git init
    git branch -M main
) else (
    echo [2/4] Git repository already initialized.
    git branch -M main >nul 2>&1
)

REM Ensure local git identity exists so commit never fails
git config user.name >nul 2>&1
if errorlevel 1 (
    git config user.name "Aditya Verma"
)
git config user.email >nul 2>&1
if errorlevel 1 (
    git config user.email "aditya@nora-browser.local"
)

REM 4. Check origin remote; prompt if not set
git remote get-url origin >nul 2>&1
if errorlevel 1 (
    echo.
    set /p "REPO_URL=Paste your GitHub Repository URL and press Enter: "
    if "%REPO_URL%"=="" (
        echo [CANCELLED] No GitHub URL entered. Local _SAFE_SNAPSHOT is still safe.
        pause
        exit /b 1
    )
    git remote add origin "%REPO_URL%"
)

REM 5. Stage, commit, and push
echo [3/4] Staging and committing source files...
git add -A
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "NORA full backup %date% %time%"
) else (
    echo [INFO] No new changes to commit; pushing current branch...
)

echo [4/4] Uploading to GitHub (origin/main)...
git push -u origin main
if errorlevel 1 (
    echo.
    echo [NOTE] Push nahi ho paaya. Check karein ki GitHub URL sahi hai aur aap signed in hain.
    echo Aapki saari local files aur _SAFE_SNAPSHOT bilkul safe hain!
    pause
    exit /b 1
)

echo.
echo ============================================================
echo   SUCCESS! Backup Complete!
echo   NORA Browser ke saare source files GitHub par upload ho gaye
echo   aur _SAFE_SNAPSHOT me local read-only copy bhi save hai.
echo ============================================================
pause
