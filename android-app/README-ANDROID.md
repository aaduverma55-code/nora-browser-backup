# NORA Browser - Android WebView Wrapper

## Project Location
`e:\nora brower\android-app`

## Output APK
`e:\nora brower\dist\NORA-Browser-Android.apk`

## Prerequisites (all on E: drive)

1. **Java JDK 8 or later** - Must be installed and `java` available in PATH
2. **Android SDK Command-line Tools** - Download and extract to:
   `e:\nora brower\android-sdk\`

## Setup Steps

1. Download Android command-line tools from:
   https://developer.android.com/studio#command-tools

2. Extract to `e:\nora brower\android-sdk\` so you have:
   ```
   e:\nora brower\android-sdk\cmdline-tools\bin\sdkmanager
   ```

3. Install required SDK packages (run from android-app directory):
   ```
   set ANDROID_SDK_ROOT=e:\nora brower\android-sdk
   %ANDROID_SDK_ROOT%\cmdline-tools\bin\sdkmanager --sdk_root=%ANDROID_SDK_ROOT% "platform-tools" "platforms;android-34" "build-tools;34.0.0"
   ```

4. Build the APK:
   ```
   build-apk.bat
   ```

## What This Does
- Creates an Android WebView wrapper that loads the NORA Browser web app
- Help & Feedback opens Gmail pre-filled to aaduverma55@gmail.com
- Creator attribution: Aditya Verma
- Zero C: drive writes (all caches on E: drive)

## Output
- Debug APK: `e:\nora brower\dist\NORA-Browser-Android.apk`
- Can be copied directly to an Android phone for sideloading/installation