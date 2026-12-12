# NORA Browser — Complete File-by-File & Line-by-Line Code Guide (Hindi / Hinglish)

> **Created by:** Aditya Verma | **Support Email:** `aaduverma55@gmail.com`  
> **Workspace:** `E:\nora brower` (Desktop Electron + Android APK)  
> **Important Rule:** `_SAFE_SNAPSHOT`, `backup_*` folders, aur `C:` drive ko kabhi touch na karein. Build caches hamesha `E:\nora brower\.build-tmp` me rakhein.

---

## 1. Complete Folder & File Inventory (Kaunsi File Kya Control Karti Hai)

### A. Desktop Root Files (`E:\nora brower\`)
- `main.js` — App ka main Electron startup entry point; pendrive storage lock, DoH DNS, Chrome User-Agent, window creation, aur sabhi managers initialize karta hai.
- `preload.js` — Main window (`index.html`) aur `renderer.js` ke beech secure IPC bridge (`window.noraAPI`) expose karta hai.
- `renderer.js` — Desktop browser ke top bar, tabs, zoom, VPN UI, Ask NORA drawer, Notes drawer, Auth modal, aur 3-dots menu ke clicks handle karta hai.
- `index.html` — Desktop browser ka main shell UI (title bar, tab strip, navigation toolbar, side panels, aur modals).
- `style.css` — Desktop shell ka main dark/light styling, glassmorphism, aur layout rules.
- `package.json` — Project metadata, Electron/Node dependencies, aur npm scripts.
- `package-lock.json` — Exact dependency versions lock file.
- `.gitignore` — Git me ignore ki jaane wali files/folders list.
- `BACKUP-NORA.bat` — Project backup lene ke liye batch script.

### B. Desktop Core Modules (`E:\nora brower\modules\`)
- `window-manager.js` — BrowserWindow create, restore, aur multi-window management karta hai.
- `view-manager.js` — WebContentsView (tabs ke andar khulne wale webpages), layout bounds, split-screen, error/retry screen, aur popup/pop-under blocking control karta hai.
- `view-preload.js` — Webpage/internal `nora://` pages (`newtab`, `search`, `settings`, `help`) ke liye `window.noraPage` bridge aur Ctrl/Middle-click gesture tracking deta hai.
- `navigation.js` — URL navigate, Back, Forward, Reload, Hard Reload, aur Stop actions chalata hai.
- `tabs.js` — Tabs create, close, switch, pin, lock, mute, group, aur discard state manage karta hai.
- `search.js` — Default search engines (`nora`, `google`, `bing`, `duckduckgo`, `brave`, `ecosia`, `yahoo`), `@keyword` shortcuts, aur search history manage karta hai.
- `adblocker.js` — Built-in network-level ad/tracker blocking (`onBeforeRequest`) aur cosmetic CSS / YouTube ad-skipper inject karta hai.
- `privacy-manager.js` — Tracking protection, DNT/GPC headers, aur third-party cookie blocking control karta hai.
- `security.js` — Permission checks aur basic URL safety validation handle karta hai.
- `security-center.js` — Suspicious/phishing URL warning page check aur HTML warning generate karta hai.
- `permissions.js` — Camera, mic, geolocation, aur notifications permissions handle karta hai.
- `cookie-manager.js` — Session cookies read/delete aur site cookie management karta hai.
- `session-manager.js` — Crash recovery aur open tabs session save/restore karta hai.
- `ipc-handlers.js` — Renderer aur `nora://` pages se aane wale saare `ipcMain` calls handle karta hai.
- `menu.js` — Native application menu aur keyboard shortcuts (`Ctrl+T`, `Ctrl+W`, `Ctrl+R`, etc.) banata hai.
- `shortcuts.js` — Keyboard shortcut bindings aur custom shortcuts config manage karta hai.
- `bookmarks.js` — Bookmarks add, edit, delete, search, aur `nora-bookmarks.json` persistence karta hai.
- `history.js` — Browsing history record, search, aur clear karta hai.
- `downloads.js` — File downloads track, pause/resume/open folder manage karta hai.
- `settings.js` — User settings load/save/reset karta hai.
- `workspaces.js` — Tab workspaces create aur switch karta hai.
- `split-screen.js` — Dual split-screen bounds aur ratio calculate karta hai.
- `reading-list.js` — Read-later articles save aur manage karta hai.
- `notes-manager.js` — Notes create, update, delete, pin, aur Quick Note save karta hai.
- `productivity.js` — Notes, reading list, aur productivity widgets coordinate karta hai.
- `password-manager.js` — Encrypted Password Vault (`nora-vault.enc`) aur login autofill manage karta hai.
- `theme-manager.js` — Dark/Light theme presets, custom themes, aur CSS variables manage karta hai.
- `backup-manager.js` — Settings, themes, bookmarks, notes, aur vault ka backup export/import karta hai.
- `media-manager.js` — Media playback aur Picture-in-Picture controls handle karta hai.
- `performance-monitor.js` — RAM/CPU/tab memory usage monitor karta hai.
- `performance-optimizer.js` — Startup timing aur low-RAM (8GB) optimizations chalata hai.
- `extension-manager.js` — Chrome/Electron extensions load/enable/disable karta hai.
- `pwa-manager.js` — Websites ko standalone PWA apps ki tarah install/launch karta hai.
- `windows-integration.js` — Windows taskbar/jump-list/protocol integration handle karta hai.
- `update-manager.js` — App updates check aur status manage karta hai.
- `error-handler.js` — Uncaught exceptions aur main-process errors log karta hai.
- `offline-cache.js` — Visited pages ka offline HTML snapshot cache karta hai.
- `vpn-manager.js` — NORA VPN connect/disconnect, proxy mode, kill-switch, aur DNS/WebRTC leak protection handle karta hai.
- `wireguard-engine.js` — WireGuard tunnel config aur Windows tunnel start/stop handle karta hai.
- `vpn-client.js` — Local VPN backend process se communication karta hai.
- `ai-assistant.js` — Ask NORA sidebar/UI ke liye AI requests route aur format karta hai.
- `nora-ai.js` — NORA AI provider config, conversation history, streaming/instant replies, aur live web search integration chalata hai.
- `nora-chat-store.js` — NORA AI chat threads ko disk par save/load karta hai.
- `nora-tts.js` — AI responses ke liye Text-to-Speech / Voice mode handle karta hai.
- `nora-auth.js` — Google Sign In / Sign Up OAuth flow aur local account status manage karta hai.

### C. Desktop Built-in Pages (`E:\nora brower\pages\`) & CSS (`E:\nora brower\css\`)
- `pages/newtab.html`, `pages/newtab.js`, `pages/newtab.css` — Start Page (`nora://newtab`): clock, date, wolf logo, search box, shortcuts, aur customization.
- `pages/search.html`, `pages/search.js` — Built-in NORA Engine Search (`nora://search?q=...`): All, AI Mode, Images, Maps, Shopping, Videos, News tabs.
- `pages/settings.html`, `pages/settings.js` — Complete Settings page (`nora://settings`).
- `pages/bookmarks.html`, `pages/bookmarks.js` — Bookmarks manager page (`nora://bookmarks`).
- `pages/history.html`, `pages/history.js` — History manager page (`nora://history`).
- `pages/downloads.html`, `pages/downloads.js` — Downloads manager page (`nora://downloads`).
- `pages/help.html`, `pages/help.js` — Help & Feedback Center (`nora://help`), screenshot capture, diagnostics, aur About NORA.
- `pages/about.html` — About NORA page.
- `pages/vpn-admin.html`, `pages/vpn-admin.css`, `pages/vpn-admin.js` — VPN Admin Console UI.
- `css/tabs.css`, `css/sidebar.css`, `css/settings.css`, `css/history.css`, `css/bookmarks.css`, `css/downloads.css`, `css/dowloads.css`, `css/newtab.css` — Har page/component ki dedicated CSS files.

### D. Brand Assets (`E:\nora brower\assets\`), Data (`E:\nora brower\data\`), Scripts (`E:\nora brower\scripts\`)
- `assets/nora-wolf.svg`, `nora-wolf-mono.svg`, `nora-wolf.png` — Geometric NORA Wolf logo (SVG & 768x768 PNG).
- `assets/nora-logo.svg`, `nora-logo-dark.svg`, `nora-logo-light.svg`, `nora-app-icon.svg`, `nora-icon.png`, `nora-icon.ico` — App logos aur Windows icon files.
- `data/nora-ai.json`, `nora-auth.json`, `nora-settings.json`, `nora-bookmarks.json`, `nora-history.json`, `nora-search-history.json`, `nora-notes.json`, `nora-quicknote.txt`, `nora-vault.enc`, `nora-vpn.json`, `vpn-auth.json`, `nora-privacy.json`, `nora-pwas.json`, `nora-workspaces.json`, `nora-extensions.json`, `nora-crash-recovery.json` — Local JSON/encrypted data files.
- `scripts/build-portable.js` — Portable Windows folder (`dist\NORA-Browser-Portable-v1.0.0-win-x64`) package karta hai.
- `scripts/build-installer.js` — Windows installer build karta hai.
- `scripts/generate-wolf-assets.js`, `build-raster-assets.js`, `generate-brand-concepts.js`, `render-brand-concepts.js`, `build-concept-a-production.js` — Brand/icon generation scripts.

### E. Android Mobile App (`E:\nora brower\android-app\`)
- `android-app/build.gradle`, `settings.gradle`, `gradle.properties`, `app/build.gradle` — Android Gradle build settings (`minSdk 26`, `targetSdk 34`, `com.norabrowser`).
- `android-app/build-apk.bat`, `gradlew`, `gradlew.bat`, `gradle/wrapper/gradle-wrapper.properties`, `README-ANDROID.md` — APK build scripts aur wrapper config.
- `android-app/app/src/main/AndroidManifest.xml` — Permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, storage) aur launcher icon (`@mipmap/ic_launcher`, `@mipmap/ic_launcher_round`).
- `android-app/app/src/main/java/com/norabrowser/MainActivity.java` — Poora Android browser: multi-tab WebView, toolbar, NORA Engine bridge, AI Mode, Noting Window, Bookmarks, History, Downloads, Vault, Sign In/Up, Settings, aur same-tab/pop-under protection.
- `android-app/app/src/main/java/com/norabrowser/AdBlocker.java` — Android WebView ke liye built-in ad/tracker domains, URL regex, aur cosmetic CSS hiding.
- `android-app/app/src/main/res/layout/activity_main.xml` — 2-row mobile browser toolbar (Back, Forward, Reload, Home, Address bar, Tabs, `⋮` Menu + Profile, Shield, Star, Zoom, VPN, `+ NORA AI`) aur WebView/Split container.
- `android-app/app/src/main/res/values/strings.xml`, `styles.xml`, `colors.xml` — App name (`NORA Browser`), support email (`aaduverma55@gmail.com`), creator (`Aditya Verma`), `#0B1020` dark theme.
- `android-app/app/src/main/res/mipmap-*` & `mipmap-anydpi-v26/` & `drawable-nodpi/ic_launcher_wolf.png` — Sabhi densities par geometric wolf app icon.
- `android-app/app/src/main/assets/index.html`, `style.css`, `app.js`, `search.html`, `search.js`, `apple-touch-icon.png` — Local bundled mobile start page & NORA Engine search UI (`file:///android_asset/`), plus `assets/www/` me desktop frontend mirror.

---

## 2. Exact Line-Number Map for Every Feature & Button

| Feature / Button | Desktop File & Exact Lines | Android File & Exact Lines |
| :--- | :--- | :--- |
| **Window Creation, Pendrive Lock, DoH DNS, Chrome UA & Startup Direct Proxy** | `main.js : Lines 10–70` (Storage Lock), `Lines 330–356` (DoH + Chrome UA + Direct Proxy), `modules/vpn-manager.js : Lines 662–690` (`disconnect` reset) | `MainActivity.java : Lines 133–169` (`onCreate`), `Lines 295–359` (`buildConfiguredWebView`, Chrome UA, images, cookies) |
| **Error / Retry Pages & No Black Screen** | `modules/view-manager.js : Lines 155–186` (`did-start-loading` / `did-stop-loading`), `Lines 269–345` (`did-fail-load` + `render-process-gone`) | `MainActivity.java : Lines 561–589` (`reloadCurrentPage` / `onResume`), `Lines 1720–1802` (`onPageStarted` / `onPageFinished` / `onRenderProcessGone` / `onReceivedError`) |
| **Same-Tab Link Navigation & Pop-under Blocking** | `modules/view-preload.js : Lines 369–384` (Ctrl/Middle-click tracker), `modules/view-manager.js : Lines 447–496` (`setWindowOpenHandler`) | `MainActivity.java : Lines 1695–1718` (`shouldOverrideUrlLoading`), `Lines 1824–1871` (`onCreateWindow` + `isDecoyGooglePopup`) |
| **Built-in Ad & Tracker Blocker** | `modules/adblocker.js : Lines 12–103` (domains/CSS), `Lines 220–272` (`shouldBlock`), `modules/privacy-manager.js : Lines 164–198` | `AdBlocker.java : Lines 16–154`, `MainActivity.java : Lines 1676–1689` (`shouldInterceptRequest`) |
| **Top Bar Buttons (Back, Forward, Reload, Home, Address Bar, Zoom, VPN, Ask NORA, Tabs, `⋮` Menu)** | `index.html : Lines 24` (`#new-tab-btn`), `Lines 63–84` (Back/Fwd/Reload/Home), `Lines 87–119` (Omnibox/Shield/Star), `Lines 130–185` (Zoom/VPN/Ask NORA/Profile/Menu) | `activity_main.xml : Lines 14–239` (Row 1 + Row 2 controls), `MainActivity.java : Lines 171–263` (`setupToolbarActions`, `updateZoom`, `refreshControlStripUi`) |
| **Start Page (Live Clock/Date, Wolf Logo, Search Box, Shortcuts & `+ Add Shortcut`)** | `pages/newtab.html : Lines 14–80` & `122–140`, `pages/newtab.js : Lines 389–540` (`renderShortcuts`, `openAddShortcutModal`) | `assets/index.html : Lines 37–75`, `assets/app.js : Lines 136–190` (`updateLiveClock`, `btn-add-shortcut`) |
| **NORA Engine & Search Engine Selector** | `modules/search.js : Lines 25–68`, `pages/search.html` & `pages/search.js : Lines 1–90` | `MainActivity.java : Lines 521–548` (`buildSearchUrl`), `Lines 1884–1985` (`NoraAndroidBridge.searchWeb`), `assets/search.html`, `assets/search.js : Lines 69–108` |
| **Ask NORA / NORA AI Mode & `data/nora-ai.json`** | `modules/nora-ai.js : Lines 23–308`, `index.html : Lines 992`, `data/nora-ai.json` | `MainActivity.java : Lines 1586–1673` (`showNoraAiModeDialog`), `assets/index.html : Lines 87–102`, `assets/app.js : Lines 115–134` |
| **Noting Window / Quick Notes** | `modules/notes-manager.js : Lines 13–145`, `index.html : Lines 305` (`#notes-list`) | `MainActivity.java : Lines 825–996` (`showNotesWindowDialog`, `saveNote`, `deleteNoteAt`), `assets/index.html : Lines 79–84` |
| **Bookmarks, History, Downloads, Password Vault, Split View** | `modules/bookmarks.js`, `history.js`, `downloads.js`, `password-manager.js : Lines 18–50`, `split-screen.js`, `index.html : Lines 366–403` | `MainActivity.java : Lines 377–474` (`toggleSplitView`), `Lines 998–1107` (Bookmarks), `Lines 1109–1167` (History), `Lines 1169–1223` (Downloads), `Lines 1225–1379` (Vault) |
| **Sign In / Sign Up & `data/nora-auth.json`** | `modules/nora-auth.js : Lines 19–135` & `326–350`, `index.html : Lines 170` & `610–625`, `data/nora-auth.json` | `MainActivity.java : Lines 1381–1476` (`showAuthDialog`) |
| **Settings, Theme, Creator Attribution & Support Email** | `pages/settings.html : Lines 110–257` & `649–652`, `pages/help.html : Lines 155` & `257–258` (`Aditya Verma`, `aaduverma55@gmail.com`) | `MainActivity.java : Lines 1478–1584` (`showSettingsDialog`), `res/values/strings.xml : Lines 1–5`, `res/values/styles.xml : Lines 1–9` |
| **Build Scripts** | `scripts/build-portable.js : Lines 1–147`, `scripts/build-installer.js` | `android-app/build-apk.bat : Lines 1–59`, `android-app/app/build.gradle : Lines 1–42` |

---

## 3. How to Update Any Feature Safely (Quick-Edit Guide)

1. **Ad-Block Domains Add/Remove Karne Ke Liye:**
   - Desktop: `E:\nora brower\modules\adblocker.js` (Lines `12–62`)
   - Android: `E:\nora brower\android-app\app\src\main\java\com\norabrowser\AdBlocker.java` (Lines `16–85`)
2. **Search Engines / NORA Engine Badalne Ke Liye:**
   - Desktop: `E:\nora brower\modules\search.js` (Lines `25–68`) aur `E:\nora brower\pages\search.js`
   - Android: `E:\nora brower\android-app\app\src\main\java\com\norabrowser\MainActivity.java` (Lines `521–548` & `1884–1985`) aur `assets/app.js` (Lines `10–16`)
3. **Top Bar Buttons / 3-Dots Menu Update Karne Ke Liye:**
   - Desktop: `E:\nora brower\index.html` (Lines `62–185`, `346–415`) aur `E:\nora brower\renderer.js`
   - Android: `E:\nora brower\android-app\app\src\main\res\layout\activity_main.xml` (Lines `14–239`) aur `MainActivity.java` (`setupToolbarActions` Lines `171–233`, `showThreeDotsMenuDialog` Lines `765–823`)
4. **NORA AI Prompts / Config Update Karne Ke Liye:**
   - Desktop: `E:\nora brower\modules\nora-ai.js` aur `E:\nora brower\data\nora-ai.json`
   - Android: `MainActivity.java` (`showNoraAiModeDialog` Lines `1586–1673`) aur `assets/app.js` (Lines `115–134`)
5. **Windows Portable Build & ZIP Banane Ke Liye (Zero C: Writes):**
   ```powershell
   $env:TEMP="E:\nora brower\.build-tmp"; $env:TMP="E:\nora brower\.build-tmp"
   cd "E:\nora brower"; node scripts/build-portable.js
   ```
6. **Android APK Build Karne Ke Liye (Zero C: Writes):**
   ```powershell
   $tmp = "E:\nora brower\.build-tmp"
   $env:TEMP=$tmp; $env:TMP=$tmp; $env:npm_config_cache=$tmp; $env:GRADLE_USER_HOME=$tmp; $env:ANDROID_USER_HOME=$tmp
   $env:JAVA_HOME="E:\nora brower\jdk-17"; $env:ANDROID_SDK_ROOT="E:\nora brower\android-sdk"
   $env:PATH="$env:JAVA_HOME\bin;E:\nora brower\gradle-8.2\gradle-8.2\bin;$env:PATH"
   cd "E:\nora brower\android-app"; cmd /c "gradle.bat assembleDebug --no-daemon"
   Copy-Item "E:\nora brower\android-app\app\build\outputs\apk\debug\app-debug.apk" "E:\nora brower\dist\NORA-Browser-Android.apk" -Force
   ```
