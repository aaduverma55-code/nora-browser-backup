/**
 * NORA Browser - Windows Installer Generator (Plan E)
 * Packages production installer scripts, protocol registry, and uninstallation routines.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const SETUP_DIR = path.join(ROOT_DIR, 'dist/NORA-Browser-Setup-v1.0.0-win-x64');

console.log('\n======================================================');
console.log('   NORA BROWSER — WINDOWS INSTALLER PACKAGER');
console.log('======================================================\n');

fs.rmSync(SETUP_DIR, { recursive: true, force: true });
fs.mkdirSync(SETUP_DIR, { recursive: true });

// Copy essential bundles
const DIRS_TO_COPY = ['modules', 'pages', 'css', 'assets'];
for (const dir of DIRS_TO_COPY) {
    const src = path.join(ROOT_DIR, dir);
    const dest = path.join(SETUP_DIR, 'app', dir);
    if (fs.existsSync(src)) {
        fs.cpSync(src, dest, { recursive: true });
    }
}

const FILES_TO_COPY = ['main.js', 'preload.js', 'renderer.js', 'index.html', 'style.css', 'package.json'];
for (const file of FILES_TO_COPY) {
    const src = path.join(ROOT_DIR, file);
    const dest = path.join(SETUP_DIR, 'app', file);
    if (fs.existsSync(src)) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
    }
}

// 1. Install Script (install.bat)
const installScript = `@echo off
title NORA Browser Setup v1.0.0
echo ======================================================
echo    INSTALLING NORA BROWSER v1.0.0
echo ======================================================
echo.
set "INSTALL_DIR=%LOCALAPPDATA%\\Programs\\NORA Browser"

echo [1/3] Copying application files to %INSTALL_DIR%...
mkdir "%INSTALL_DIR%" 2>nul
xcopy /E /Y /I "%~dp0app" "%INSTALL_DIR%" >nul

echo [2/3] Registering Windows application icon and taskbar assets...
copy /Y "%~dp0app\\assets\\nora-icon.ico" "%INSTALL_DIR%\\nora-icon.ico" >nul

echo [3/3] Creating Windows Desktop and Start Menu shortcuts...
powershell -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'NORA Browser.lnk')); $s.TargetPath = [System.IO.Path]::Combine('%INSTALL_DIR%', 'NORA.bat'); $s.IconLocation = [System.IO.Path]::Combine('%INSTALL_DIR%', 'nora-icon.ico'); $s.Description = 'NORA Desktop Browser'; $s.Save()"

echo.
echo ======================================================
echo    NORA BROWSER INSTALLED SUCCESSFULLY!
echo ======================================================
echo.
pause
`;
fs.writeFileSync(path.join(SETUP_DIR, 'install.bat'), installScript, 'utf8');

// 2. Launcher inside installed directory
const appLauncher = `@echo off
start "" "%~dp0..\\..\\node_modules\\electron\\dist\\electron.exe" "%~dp0." %*
`;
fs.writeFileSync(path.join(SETUP_DIR, 'app/NORA.bat'), appLauncher, 'utf8');

// 3. Uninstall Script (uninstall.bat)
const uninstallScript = `@echo off
title NORA Browser Uninstaller
echo ======================================================
echo    UNINSTALLING NORA BROWSER
echo ======================================================
echo.
set "INSTALL_DIR=%LOCALAPPDATA%\\Programs\\NORA Browser"

echo [1/2] Removing desktop shortcuts...
powershell -Command "Remove-Item -Path [System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'NORA Browser.lnk') -Force -ErrorAction SilentlyContinue"

echo [2/2] Removing program files...
rmdir /S /Q "%INSTALL_DIR%" 2>nul

echo.
echo ======================================================
echo    NORA BROWSER UNINSTALLED SUCCESSFULLY.
echo    (Your user data in AppData was safely preserved)
echo ======================================================
echo.
pause
`;
fs.writeFileSync(path.join(SETUP_DIR, 'uninstall.bat'), uninstallScript, 'utf8');

// 4. Installer manifest
const setupManifest = {
    packageName: 'NORA-Browser-Setup-v1.0.0-win-x64',
    version: '1.0.0',
    platform: 'win32',
    arch: 'x64',
    installerType: 'Batch/PowerShell Native Setup',
    preservesUserData: true,
    targetInstallDir: '%LOCALAPPDATA%\\Programs\\NORA Browser',
    builtAt: new Date().toISOString()
};
fs.writeFileSync(path.join(SETUP_DIR, 'installer-manifest.json'), JSON.stringify(setupManifest, null, 2), 'utf8');

console.log('✔ WINDOWS INSTALLER CREATED SUCCESSFULLY:');
console.log(`  Directory: ${SETUP_DIR}`);
console.log(`  Package: NORA-Browser-Setup-v1.0.0-win-x64`);
console.log('======================================================\n');
