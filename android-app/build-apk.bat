@echo off
:: NORA Browser Android APK Build Script
:: All build caches and Android SDK are kept on E: drive only (zero C: drive writes)

setlocal

:: Set Android SDK location on E: drive
set "ANDROID_SDK_ROOT=e:\nora brower\android-sdk"
set "ANDROID_HOME=%ANDROID_SDK_ROOT%"
set "GRADLE_USER_HOME=e:\nora brower\android-app\.gradle-cache"

echo ============================================
echo  NORA Browser Android APK Builder
echo ============================================
echo.
echo Android SDK Root: %ANDROID_SDK_ROOT%
echo Gradle Cache:     %GRADLE_USER_HOME%
echo.

:: Check if Android SDK exists
if not exist "%ANDROID_SDK_ROOT%\cmdline-tools" (
    echo [ERROR] Android SDK not found at %ANDROID_SDK_ROOT%
    echo.
    echo Please download Android command-line tools to:
    echo   e:\nora brower\android-sdk\
    echo.
    echo 1. Download commandlinetools-win-*.zip from:
    echo     https://developer.android.com/studio#command-tools
    echo 2. Extract to e:\nora brower\android-sdk\
    echo 3. Run: sdkmanager --install "platform-tools" "platforms;android-34" "build-tools;34.0.0"
    echo.
    goto end
)

:: Check if Java is available
where java >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Java JDK not found in PATH.
    echo Please install Java JDK and ensure 'java' is available in PATH.
    goto end
)

echo Building APK...
call gradlew assembleDebug

if exist "app\build\outputs\apk\debug\app-debug.apk" (
    echo.
    echo [SUCCESS] APK built successfully!
    echo Location: app\build\outputs\apk\debug\app-debug.apk
    copy "app\build\outputs\apk\debug\app-debug.apk" "e:\nora brower\dist\NORA-Browser-Android.apk"
    echo Copied to: e:\nora brower\dist\NORA-Browser-Android.apk
) else (
    echo [ERROR] APK was not produced. Check build output above.
)

:end
endlocal
echo.
echo Build script finished.