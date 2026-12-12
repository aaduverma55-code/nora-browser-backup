package com.norabrowser;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.speech.tts.TextToSpeech;
import android.text.InputType;
import android.util.Patterns;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends AppCompatActivity {

    private static final String HOME_URL = "file:///android_asset/index.html";
    private static final String PREFS_NAME = "nora_android_prefs";
    private static final String KEY_SEARCH_ENGINE = "search_engine";
    private static final String KEY_ADBLOCK_ENABLED = "adblock_enabled";
    private static final String KEY_LOAD_IMAGES = "load_images";
    private static final String KEY_SAME_TAB_PROTECT = "same_tab_protect";
    private static final String KEY_DARK_THEME = "dark_theme";
    private static final String KEY_VPN_ENABLED = "vpn_enabled";
    private static final String KEY_NOTES_JSON = "nora_notes_json";
    private static final String KEY_BOOKMARKS_JSON = "nora_bookmarks_json";
    private static final String KEY_HISTORY_JSON = "nora_history_json";
    private static final String KEY_DOWNLOADS_JSON = "nora_downloads_json";
    private static final String KEY_VAULT_JSON = "nora_vault_json";
    private static final String KEY_AUTH_EMAIL = "auth_email";
    private static final String KEY_AUTH_NAME = "auth_name";
    private static final int FILE_CHOOSER_REQUEST_CODE = 1;

    private static final int COLOR_BG_DARK = Color.parseColor("#0B1020");
    private static final int COLOR_BG_LIGHT = Color.parseColor("#F8FAFC");
    private static final int COLOR_CARD = Color.parseColor("#151E32");
    private static final int COLOR_TEXT = Color.parseColor("#F8FAFC");
    private static final int COLOR_MUTED = Color.parseColor("#94A3B8");
    private static final int COLOR_BLUE = Color.parseColor("#38BDF8");

    private LinearLayout rootContainer;
    private LinearLayout topToolbar;
    private LinearLayout webViewContainer;
    private ProgressBar progressBar;
    private EditText addressBar;
    private TextView btnBack;
    private TextView btnForward;
    private TextView btnReload;
    private TextView btnHome;
    private TextView btnTabs;
    private TextView btnMenu;

    private TextView btnProfile;
    private TextView btnShield;
    private TextView btnStar;
    private TextView btnZoomOut;
    private TextView txtZoom;
    private TextView btnZoomIn;
    private TextView btnVpn;
    private TextView btnAiMode;

    private SharedPreferences prefs;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private static final String KEY_AI_VOICE = "ai_voice_preset";
    private final List<BrowserTab> tabs = new ArrayList<>();
    private int activeTabIndex = -1;
    private int secondaryTabIndex = -1;
    private boolean splitViewEnabled = false;
    private int zoomPercent = 100;
    private final AtomicInteger blockedCount = new AtomicInteger(0);
    private long lastMainNavigationMs = 0L;
    private long lastPopupAttemptMs = 0L;

    private static class BrowserTab {
        final WebView webView;
        String title = "NORA Home";
        String url = HOME_URL;

        BrowserTab(WebView webView) {
            this.webView = webView;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        tts = new TextToSpeech(this, status -> {
            ttsReady = (status == TextToSpeech.SUCCESS);
        });

        rootContainer = findViewById(R.id.root_container);
        topToolbar = findViewById(R.id.top_toolbar);
        webViewContainer = findViewById(R.id.webview_container);
        progressBar = findViewById(R.id.page_progress);
        addressBar = findViewById(R.id.address_bar);
        btnBack = findViewById(R.id.btn_back);
        btnForward = findViewById(R.id.btn_forward);
        btnReload = findViewById(R.id.btn_reload);
        btnHome = findViewById(R.id.btn_home);
        btnTabs = findViewById(R.id.btn_tabs);
        btnMenu = findViewById(R.id.btn_menu);

        btnProfile = findViewById(R.id.btn_profile);
        btnShield = findViewById(R.id.btn_shield);
        btnStar = findViewById(R.id.btn_star);
        btnZoomOut = findViewById(R.id.btn_zoom_out);
        txtZoom = findViewById(R.id.txt_zoom);
        btnZoomIn = findViewById(R.id.btn_zoom_in);
        btnVpn = findViewById(R.id.btn_vpn);
        btnAiMode = findViewById(R.id.btn_ai_mode);

        setupToolbarActions();
        applyThemeUi();
        refreshControlStripUi();

        String initialUrl = getIntent().getStringExtra("url");
        if (initialUrl == null || initialUrl.trim().isEmpty()) {
            initialUrl = HOME_URL;
        }
        createNewTab(initialUrl, true);
    }

    private void setupToolbarActions() {
        btnBack.setOnClickListener(v -> {
            WebView wv = getActiveWebView();
            if (wv != null && wv.canGoBack()) {
                wv.goBack();
            }
        });

        btnForward.setOnClickListener(v -> {
            WebView wv = getActiveWebView();
            if (wv != null && wv.canGoForward()) {
                wv.goForward();
            }
        });

        btnReload.setOnClickListener(v -> reloadCurrentPage());
        btnHome.setOnClickListener(v -> loadInActiveTab(HOME_URL));
        btnTabs.setOnClickListener(v -> showTabsSwitcherDialog());
        btnMenu.setOnClickListener(v -> showThreeDotsMenuDialog());

        btnProfile.setOnClickListener(v -> showAuthDialog());
        btnShield.setOnClickListener(v -> {
            boolean next = !isAdBlockEnabled();
            prefs.edit().putBoolean(KEY_ADBLOCK_ENABLED, next).apply();
            refreshControlStripUi();
            Toast.makeText(this, "Ad & Popup Shield: " + (next ? "ON" : "OFF"), Toast.LENGTH_SHORT).show();
        });
        btnStar.setOnClickListener(v -> {
            BrowserTab tab = getActiveTab();
            if (tab != null && tab.url != null && !tab.url.startsWith("data:")) {
                addBookmark(tab.title, tab.url);
            }
        });
        btnZoomOut.setOnClickListener(v -> updateZoom(zoomPercent - 10));
        btnZoomIn.setOnClickListener(v -> updateZoom(zoomPercent + 10));
        btnVpn.setOnClickListener(v -> {
            boolean next = !prefs.getBoolean(KEY_VPN_ENABLED, false);
            prefs.edit().putBoolean(KEY_VPN_ENABLED, next).apply();
            refreshControlStripUi();
            Toast.makeText(this, next ? "NORA Privacy Proxy Shield ON" : "Direct Networking Mode", Toast.LENGTH_SHORT).show();
        });
        btnAiMode.setOnClickListener(v -> showNoraAiModeDialog());

        addressBar.setOnEditorActionListener((v, actionId, event) -> {
            boolean isEnter = event != null
                    && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                    && event.getAction() == KeyEvent.ACTION_DOWN;
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_SEARCH || isEnter) {
                navigateFromAddressBar(addressBar.getText().toString());
                hideKeyboard(addressBar);
                addressBar.clearFocus();
                return true;
            }
            return false;
        });
    }

    private void updateZoom(int newPercent) {
        zoomPercent = Math.max(60, Math.min(200, newPercent));
        txtZoom.setText(zoomPercent + "%");
        WebView wv = getActiveWebView();
        if (wv != null) {
            wv.getSettings().setTextZoom(zoomPercent);
        }
    }

    private void refreshControlStripUi() {
        String email = prefs.getString(KEY_AUTH_EMAIL, "");
        String name = prefs.getString(KEY_AUTH_NAME, "");
        if (!email.isEmpty()) {
            btnProfile.setText(name.isEmpty() ? email.split("@")[0] : name);
            btnProfile.setTextColor(COLOR_BLUE);
        } else {
            btnProfile.setText("Sign In");
            btnProfile.setTextColor(COLOR_TEXT);
        }

        boolean shieldOn = isAdBlockEnabled();
        btnShield.setText("Shield: " + (shieldOn ? "ON (" + blockedCount.get() + ")" : "OFF"));
        btnShield.setTextColor(shieldOn ? COLOR_BLUE : COLOR_MUTED);

        boolean vpnOn = prefs.getBoolean(KEY_VPN_ENABLED, false);
        btnVpn.setText(vpnOn ? "VPN: ON" : "VPN: OFF");
        btnVpn.setTextColor(vpnOn ? COLOR_BLUE : COLOR_MUTED);
        txtZoom.setText(zoomPercent + "%");
    }

    private int getSurfaceColor() {
        return prefs.getBoolean(KEY_DARK_THEME, true) ? COLOR_BG_DARK : COLOR_BG_LIGHT;
    }

    private void applyThemeUi() {
        int surface = getSurfaceColor();
        if (rootContainer != null) rootContainer.setBackgroundColor(surface);
        if (webViewContainer != null) webViewContainer.setBackgroundColor(surface);
        if (topToolbar != null) topToolbar.setBackgroundColor(COLOR_BG_DARK);
        for (BrowserTab tab : tabs) {
            if (tab.webView != null) {
                tab.webView.setBackgroundColor(surface);
            }
        }
    }

    private void hideKeyboard(View view) {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null && view != null) {
            imm.hideSoftInputFromWindow(view.getWindowToken(), 0);
        }
    }

    private WebView getActiveWebView() {
        if (activeTabIndex >= 0 && activeTabIndex < tabs.size()) {
            return tabs.get(activeTabIndex).webView;
        }
        return null;
    }

    private BrowserTab getActiveTab() {
        if (activeTabIndex >= 0 && activeTabIndex < tabs.size()) {
            return tabs.get(activeTabIndex);
        }
        return null;
    }

    private WebView buildConfiguredWebView() {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(getSurfaceColor());
        wv.setLayerType(View.LAYER_TYPE_NONE, null);
        wv.setVerticalScrollBarEnabled(false);

        WebSettings webSettings = wv.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);
        webSettings.setDatabaseEnabled(true);
        webSettings.setCacheMode(WebSettings.LOAD_DEFAULT);
        boolean loadImages = prefs.getBoolean(KEY_LOAD_IMAGES, true);
        webSettings.setLoadsImagesAutomatically(loadImages);
        webSettings.setBlockNetworkImage(!loadImages);
        webSettings.setUseWideViewPort(true);
        webSettings.setLoadWithOverviewMode(true);
        webSettings.setAllowFileAccess(true);
        webSettings.setAllowContentAccess(true);
        webSettings.setAllowUniversalAccessFromFileURLs(true);
        webSettings.setAllowFileAccessFromFileURLs(true);
        webSettings.setGeolocationEnabled(true);
        webSettings.setBuiltInZoomControls(true);
        webSettings.setDisplayZoomControls(false);
        webSettings.setTextZoom(zoomPercent);
        webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webSettings.setJavaScriptCanOpenWindowsAutomatically(false);
        webSettings.setSupportMultipleWindows(true);

        String defaultUa = webSettings.getUserAgentString();
        if (defaultUa != null && defaultUa.contains("; wv")) {
            webSettings.setUserAgentString(defaultUa.replace("; wv", ""));
        }

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);

        wv.setWebViewClient(new NORAWebViewClient());
        wv.setWebChromeClient(new NORAWebChromeClient());
        wv.addJavascriptInterface(new NoraAndroidBridge(this), "NoraAndroid");
        wv.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                enqueueDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
        return wv;
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setMimeType(mimeType);
            req.addRequestHeader("User-Agent", userAgent);
            req.setTitle(filename);
            req.setDescription("Downloading via NORA Browser");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(req);
                recordDownload(filename, url);
                Toast.makeText(this, "Downloading: " + filename, Toast.LENGTH_SHORT).show();
            }
        } catch (Exception e) {
            Toast.makeText(this, "Download failed: " + e.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    private void createNewTab(String url, boolean switchToTab) {
        WebView wv = buildConfiguredWebView();
        BrowserTab tab = new BrowserTab(wv);
        tab.url = (url == null || url.trim().isEmpty()) ? HOME_URL : url.trim();
        tabs.add(tab);
        int newIndex = tabs.size() - 1;
        if (switchToTab || activeTabIndex == -1) {
            switchToTab(newIndex);
        }
        wv.loadUrl(tab.url);
        updateTabCounterUi();
    }

    private void renderWebViewLayout() {
        webViewContainer.removeAllViews();
        if (activeTabIndex < 0 || activeTabIndex >= tabs.size()) {
            return;
        }
        BrowserTab primary = tabs.get(activeTabIndex);
        if (splitViewEnabled && tabs.size() >= 2) {
            if (secondaryTabIndex < 0 || secondaryTabIndex >= tabs.size() || secondaryTabIndex == activeTabIndex) {
                secondaryTabIndex = (activeTabIndex + 1) % tabs.size();
            }
            BrowserTab secondary = tabs.get(secondaryTabIndex);
            detachFromParent(primary.webView);
            detachFromParent(secondary.webView);

            primary.webView.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            secondary.webView.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            View divider = new View(this);
            divider.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
            divider.setBackgroundColor(COLOR_BLUE);

            webViewContainer.addView(primary.webView);
            webViewContainer.addView(divider);
            webViewContainer.addView(secondary.webView);
            secondary.webView.setVisibility(View.VISIBLE);
            secondary.webView.onResume();
        } else {
            splitViewEnabled = false;
            detachFromParent(primary.webView);
            primary.webView.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            webViewContainer.addView(primary.webView);
        }
        primary.webView.setVisibility(View.VISIBLE);
        primary.webView.setAlpha(1.0f);
        primary.webView.onResume();
        syncToolbarWithTab(primary);
        updateTabCounterUi();
    }

    private static void detachFromParent(View v) {
        if (v != null && v.getParent() instanceof ViewGroup) {
            ((ViewGroup) v.getParent()).removeView(v);
        }
    }

    private void switchToTab(int index) {
        if (index < 0 || index >= tabs.size()) {
            return;
        }
        activeTabIndex = index;
        renderWebViewLayout();
    }

    private void toggleSplitView() {
        if (splitViewEnabled) {
            splitViewEnabled = false;
            renderWebViewLayout();
            Toast.makeText(this, "Split View OFF", Toast.LENGTH_SHORT).show();
            return;
        }
        if (tabs.size() < 2) {
            createNewTab(HOME_URL, false);
        }
        secondaryTabIndex = (activeTabIndex + 1) % tabs.size();
        splitViewEnabled = true;
        renderWebViewLayout();
        Toast.makeText(this, "Split View ON", Toast.LENGTH_SHORT).show();
    }

    private void closeTab(int index) {
        if (index < 0 || index >= tabs.size()) {
            return;
        }
        BrowserTab removed = tabs.remove(index);
        detachFromParent(removed.webView);
        removed.webView.stopLoading();
        removed.webView.destroy();
        if (tabs.isEmpty()) {
            activeTabIndex = -1;
            splitViewEnabled = false;
            createNewTab(HOME_URL, true);
            return;
        }
        if (activeTabIndex >= tabs.size()) {
            activeTabIndex = tabs.size() - 1;
        } else if (index < activeTabIndex) {
            activeTabIndex--;
        }
        if (tabs.size() < 2) {
            splitViewEnabled = false;
        }
        renderWebViewLayout();
    }

    private void updateTabCounterUi() {
        if (btnTabs != null) {
            btnTabs.setText(String.valueOf(tabs.size()));
        }
    }

    private void syncToolbarWithTab(BrowserTab tab) {
        if (tab == null || tab.webView == null) return;
        String currentUrl = tab.webView.getUrl();
        if (currentUrl == null || currentUrl.isEmpty()) {
            currentUrl = tab.url;
        }
        if (currentUrl != null && currentUrl.startsWith("file:///android_asset/search.html")) {
            try {
                String q = Uri.parse(currentUrl).getQueryParameter("q");
                addressBar.setText(q != null ? q : "");
            } catch (Exception e) {
                addressBar.setText("");
            }
        } else if (currentUrl != null && currentUrl.startsWith("file:///android_asset/")) {
            addressBar.setText("");
            addressBar.setHint("Search NORA Engine or URL...");
        } else if (currentUrl != null && !currentUrl.startsWith("data:")) {
            addressBar.setText(currentUrl);
        }
        btnBack.setTextColor(tab.webView.canGoBack() ? COLOR_TEXT : COLOR_MUTED);
        btnForward.setTextColor(tab.webView.canGoForward() ? COLOR_TEXT : COLOR_MUTED);
    }

    private void navigateFromAddressBar(String rawInput) {
        String input = rawInput == null ? "" : rawInput.trim();
        if (input.isEmpty() || input.equalsIgnoreCase("nora://newtab") || input.equalsIgnoreCase("nora://newtab/") || input.equalsIgnoreCase("about:home")) {
            loadInActiveTab(HOME_URL);
            return;
        }
        if (input.equalsIgnoreCase("nora://help") || input.equalsIgnoreCase("nora://help/")) {
            loadInActiveTab("file:///android_asset/index.html#help");
            return;
        }
        if (input.equalsIgnoreCase("nora://search") || input.equalsIgnoreCase("nora://search/")) {
            loadInActiveTab("file:///android_asset/search.html");
            return;
        }
        String target;
        if (input.startsWith("http://") || input.startsWith("https://") || input.startsWith("file://")) {
            target = input;
        } else if (!input.contains(" ") && Patterns.WEB_URL.matcher(input).matches()) {
            target = "https://" + input;
        } else {
            target = buildSearchUrl(input);
        }
        loadInActiveTab(target);
    }

    private String buildSearchUrl(String query) {
        String engine = prefs.getString(KEY_SEARCH_ENGINE, "nora");
        String base;
        switch (engine) {
            case "duckduckgo":
                base = "https://duckduckgo.com/?q=";
                break;
            case "google":
                base = "https://www.google.com/search?q=";
                break;
            case "bing":
                base = "https://www.bing.com/search?q=";
                break;
            case "wikipedia":
                base = "https://en.m.wikipedia.org/wiki/Special:Search?search=";
                break;
            case "nora":
            default:
                base = "file:///android_asset/search.html?q=";
                break;
        }
        try {
            return base + URLEncoder.encode(query, StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return base + Uri.encode(query);
        }
    }

    private void loadInActiveTab(String url) {
        WebView wv = getActiveWebView();
        if (wv == null) {
            createNewTab(url, true);
            return;
        }
        lastMainNavigationMs = System.currentTimeMillis();
        wv.setVisibility(View.VISIBLE);
        wv.setAlpha(1.0f);
        wv.loadUrl(url);
    }

    public void reloadCurrentPage() {
        WebView wv = getActiveWebView();
        if (wv == null) return;
        wv.setBackgroundColor(getSurfaceColor());
        wv.setVisibility(View.VISIBLE);
        wv.setAlpha(1.0f);
        wv.reload();
        wv.postInvalidateOnAnimation();
    }

    @Override
    protected void onResume() {
        super.onResume();
        WebView wv = getActiveWebView();
        if (wv != null) {
            wv.setBackgroundColor(getSurfaceColor());
            wv.onResume();
            wv.resumeTimers();
            wv.setVisibility(View.VISIBLE);
            wv.setAlpha(1.0f);
            wv.postInvalidateOnAnimation();
        }
    }

    @Override
    protected void onPause() {
        WebView wv = getActiveWebView();
        if (wv != null) {
            wv.onPause();
        }
        super.onPause();
    }

    private boolean isAdBlockEnabled() {
        return prefs.getBoolean(KEY_ADBLOCK_ENABLED, true);
    }

    private boolean isSameTabProtectionEnabled() {
        return prefs.getBoolean(KEY_SAME_TAB_PROTECT, true);
    }

    private BrowserTab findTabByWebView(WebView wv) {
        for (BrowserTab tab : tabs) {
            if (tab.webView == wv) {
                return tab;
            }
        }
        return null;
    }

    private void recordHistory(String url, String title) {
        if (url == null || url.startsWith("file://") || url.startsWith("data:")) {
            return;
        }
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_HISTORY_JSON, "[]"));
            JSONArray next = new JSONArray();
            JSONObject entry = new JSONObject();
            entry.put("url", url);
            entry.put("title", (title == null || title.isEmpty()) ? url : title);
            entry.put("time", System.currentTimeMillis());
            next.put(entry);
            for (int i = 0; i < arr.length() && next.length() < 50; i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item != null && !url.equals(item.optString("url"))) {
                    next.put(item);
                }
            }
            prefs.edit().putString(KEY_HISTORY_JSON, next.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void recordDownload(String filename, String url) {
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_DOWNLOADS_JSON, "[]"));
            JSONArray next = new JSONArray();
            JSONObject entry = new JSONObject();
            entry.put("name", filename);
            entry.put("url", url);
            entry.put("time", System.currentTimeMillis());
            next.put(entry);
            for (int i = 0; i < arr.length() && next.length() < 30; i++) {
                next.put(arr.get(i));
            }
            prefs.edit().putString(KEY_DOWNLOADS_JSON, next.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private AlertDialog.Builder createDarkDialogBuilder(String title) {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        if (title != null) {
            builder.setTitle(title);
        }
        return builder;
    }

    private void showStyledDarkDialog(String title, View contentView) {
        AlertDialog dialog = createDarkDialogBuilder(title)
                .setView(contentView)
                .setNegativeButton("Close", null)
                .create();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        dialog.show();
    }

    private LinearLayout createDarkContainer() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(COLOR_BG_DARK);
        int pad = dp(16);
        box.setPadding(pad, dp(10), pad, pad);
        return box;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private Button createStyledButton(String text, boolean primary) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setAllCaps(false);
        btn.setTextColor(primary ? Color.parseColor("#04121F") : COLOR_TEXT);
        btn.setBackgroundColor(primary ? COLOR_BLUE : COLOR_CARD);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        lp.topMargin = dp(8);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void showTabsSwitcherDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];

        for (int i = 0; i < tabs.size(); i++) {
            final int tabIdx = i;
            BrowserTab t = tabs.get(i);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setBackgroundColor(i == activeTabIndex ? Color.parseColor("#1E293B") : COLOR_CARD);
            row.setPadding(dp(12), dp(10), dp(12), dp(10));
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            rowLp.bottomMargin = dp(8);
            row.setLayoutParams(rowLp);

            TextView label = new TextView(this);
            String title = (t.title == null || t.title.isEmpty()) ? "NORA Home" : t.title;
            label.setText((i == activeTabIndex ? "\u25CF " : "") + title);
            label.setTextColor(i == activeTabIndex ? COLOR_BLUE : COLOR_TEXT);
            label.setTextSize(14);
            label.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            label.setOnClickListener(v -> {
                switchToTab(tabIdx);
                if (holder[0] != null) holder[0].dismiss();
            });

            TextView closeBtn = new TextView(this);
            closeBtn.setText("  \u2715  ");
            closeBtn.setTextColor(COLOR_MUTED);
            closeBtn.setTextSize(15);
            closeBtn.setOnClickListener(v -> {
                closeTab(tabIdx);
                if (holder[0] != null) holder[0].dismiss();
            });

            row.addView(label);
            row.addView(closeBtn);
            list.addView(row);
        }

        scroll.addView(list);
        root.addView(scroll);

        Button newTabBtn = createStyledButton("+ New Tab", true);
        newTabBtn.setOnClickListener(v -> {
            createNewTab(HOME_URL, true);
            if (holder[0] != null) holder[0].dismiss();
        });
        root.addView(newTabBtn);

        holder[0] = createDarkDialogBuilder("Open Tabs (" + tabs.size() + ")")
                .setView(root)
                .setNegativeButton("Done", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showThreeDotsMenuDialog() {
        String signedEmail = prefs.getString(KEY_AUTH_EMAIL, "");
        String authLabel = signedEmail.isEmpty() ? "Sign In / Sign Up" : "Account (" + signedEmail + ")";
        String splitLabel = splitViewEnabled ? "Exit Split View" : "Split View";
        String[] items = new String[]{
                "New Tab",
                splitLabel,
                "Noting Window",
                "NORA AI Mode",
                "Bookmarks Manager",
                "History",
                "Downloads",
                "Password Vault",
                authLabel,
                "Settings"
        };

        AlertDialog dialog = createDarkDialogBuilder("NORA Menu")
                .setItems(items, (d, which) -> {
                    switch (which) {
                        case 0:
                            createNewTab(HOME_URL, true);
                            break;
                        case 1:
                            toggleSplitView();
                            break;
                        case 2:
                            showNotesWindowDialog();
                            break;
                        case 3:
                            showNoraAiModeDialog();
                            break;
                        case 4:
                            showBookmarksDialog();
                            break;
                        case 5:
                            showHistoryDialog();
                            break;
                        case 6:
                            showDownloadsDialog();
                            break;
                        case 7:
                            showPasswordVaultDialog();
                            break;
                        case 8:
                            showAuthDialog();
                            break;
                        case 9:
                            showSettingsDialog();
                            break;
                    }
                })
                .setNegativeButton("Cancel", null)
                .create();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        dialog.show();
    }

    private void showNotesWindowDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];
        try {
            JSONArray notes = new JSONArray(prefs.getString(KEY_NOTES_JSON, "[]"));
            if (notes.length() == 0) {
                TextView empty = new TextView(this);
                empty.setText("No saved notes on this device yet. Tap '+ New Note' below.");
                empty.setTextColor(COLOR_MUTED);
                empty.setPadding(0, dp(8), 0, dp(8));
                list.addView(empty);
            }
            for (int i = 0; i < notes.length(); i++) {
                final int idx = i;
                JSONObject note = notes.optJSONObject(i);
                if (note == null) continue;
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setBackgroundColor(COLOR_CARD);
                card.setPadding(dp(12), dp(10), dp(12), dp(10));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = dp(8);
                card.setLayoutParams(lp);

                TextView t = new TextView(this);
                t.setText(note.optString("title", "Untitled Note"));
                t.setTextColor(COLOR_BLUE);
                t.setTextSize(15);

                TextView body = new TextView(this);
                body.setText(note.optString("body", ""));
                body.setTextColor(COLOR_TEXT);
                body.setTextSize(13);
                body.setPadding(0, dp(4), 0, dp(6));

                LinearLayout actions = new LinearLayout(this);
                actions.setOrientation(LinearLayout.HORIZONTAL);
                TextView editBtn = new TextView(this);
                editBtn.setText("Edit   ");
                editBtn.setTextColor(COLOR_BLUE);
                editBtn.setOnClickListener(v -> {
                    if (holder[0] != null) holder[0].dismiss();
                    showEditNoteDialog(idx);
                });
                TextView delBtn = new TextView(this);
                delBtn.setText("Delete");
                delBtn.setTextColor(Color.parseColor("#F87171"));
                delBtn.setOnClickListener(v -> {
                    deleteNoteAt(idx);
                    if (holder[0] != null) holder[0].dismiss();
                    showNotesWindowDialog();
                });
                actions.addView(editBtn);
                actions.addView(delBtn);

                card.addView(t);
                card.addView(body);
                card.addView(actions);
                list.addView(card);
            }
        } catch (Exception ignored) {
        }

        scroll.addView(list);
        root.addView(scroll);

        Button addBtn = createStyledButton("+ New Note", true);
        addBtn.setOnClickListener(v -> {
            if (holder[0] != null) holder[0].dismiss();
            showEditNoteDialog(-1);
        });
        root.addView(addBtn);

        holder[0] = createDarkDialogBuilder("Noting Window")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showEditNoteDialog(final int editIndex) {
        LinearLayout root = createDarkContainer();
        final EditText titleInput = new EditText(this);
        titleInput.setHint("Note title...");
        titleInput.setTextColor(COLOR_TEXT);
        titleInput.setHintTextColor(COLOR_MUTED);
        titleInput.setBackgroundColor(COLOR_CARD);
        titleInput.setPadding(dp(10), dp(10), dp(10), dp(10));

        final EditText bodyInput = new EditText(this);
        bodyInput.setHint("Write your note saved on this device...");
        bodyInput.setTextColor(COLOR_TEXT);
        bodyInput.setHintTextColor(COLOR_MUTED);
        bodyInput.setBackgroundColor(COLOR_CARD);
        bodyInput.setMinLines(4);
        bodyInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bLp.topMargin = dp(10);
        bodyInput.setLayoutParams(bLp);

        if (editIndex >= 0) {
            try {
                JSONArray notes = new JSONArray(prefs.getString(KEY_NOTES_JSON, "[]"));
                JSONObject existing = notes.optJSONObject(editIndex);
                if (existing != null) {
                    titleInput.setText(existing.optString("title", ""));
                    bodyInput.setText(existing.optString("body", ""));
                }
            } catch (Exception ignored) {
            }
        }

        root.addView(titleInput);
        root.addView(bodyInput);

        AlertDialog dialog = createDarkDialogBuilder(editIndex >= 0 ? "Edit Note" : "New Note")
                .setView(root)
                .setPositiveButton("Save", (d, w) -> {
                    saveNote(editIndex, titleInput.getText().toString().trim(), bodyInput.getText().toString().trim());
                    showNotesWindowDialog();
                })
                .setNegativeButton("Cancel", (d, w) -> showNotesWindowDialog())
                .create();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        dialog.show();
    }

    private void saveNote(int editIndex, String title, String body) {
        try {
            JSONArray notes = new JSONArray(prefs.getString(KEY_NOTES_JSON, "[]"));
            JSONObject obj = new JSONObject();
            obj.put("title", title.isEmpty() ? "Untitled Note" : title);
            obj.put("body", body);
            obj.put("updatedAt", System.currentTimeMillis());
            if (editIndex >= 0 && editIndex < notes.length()) {
                notes.put(editIndex, obj);
            } else {
                JSONArray next = new JSONArray();
                next.put(obj);
                for (int i = 0; i < notes.length(); i++) {
                    next.put(notes.get(i));
                }
                notes = next;
            }
            prefs.edit().putString(KEY_NOTES_JSON, notes.toString()).apply();
            Toast.makeText(this, "Note saved on this device", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    private void deleteNoteAt(int idx) {
        try {
            JSONArray notes = new JSONArray(prefs.getString(KEY_NOTES_JSON, "[]"));
            JSONArray next = new JSONArray();
            for (int i = 0; i < notes.length(); i++) {
                if (i != idx) next.put(notes.get(i));
            }
            prefs.edit().putString(KEY_NOTES_JSON, next.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void showBookmarksDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];
        Button addCurrentBtn = createStyledButton("+ Bookmark Current Page", true);
        addCurrentBtn.setOnClickListener(v -> {
            BrowserTab tab = getActiveTab();
            if (tab != null && tab.url != null && !tab.url.startsWith("data:")) {
                addBookmark(tab.title, tab.url);
                if (holder[0] != null) holder[0].dismiss();
                showBookmarksDialog();
            }
        });
        root.addView(addCurrentBtn);

        try {
            JSONArray bms = new JSONArray(prefs.getString(KEY_BOOKMARKS_JSON, "[]"));
            if (bms.length() == 0) {
                TextView empty = new TextView(this);
                empty.setText("No bookmarks saved yet.");
                empty.setTextColor(COLOR_MUTED);
                empty.setPadding(0, dp(10), 0, dp(10));
                list.addView(empty);
            }
            for (int i = 0; i < bms.length(); i++) {
                final int idx = i;
                JSONObject bm = bms.optJSONObject(i);
                if (bm == null) continue;
                final String url = bm.optString("url", HOME_URL);
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setBackgroundColor(COLOR_CARD);
                row.setPadding(dp(12), dp(10), dp(12), dp(10));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = dp(8);
                row.setLayoutParams(lp);

                TextView label = new TextView(this);
                label.setText(bm.optString("title", url));
                label.setTextColor(COLOR_TEXT);
                label.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                label.setOnClickListener(v -> {
                    loadInActiveTab(url);
                    if (holder[0] != null) holder[0].dismiss();
                });

                TextView del = new TextView(this);
                del.setText("  \u2715  ");
                del.setTextColor(COLOR_MUTED);
                del.setOnClickListener(v -> {
                    deleteBookmarkAt(idx);
                    if (holder[0] != null) holder[0].dismiss();
                    showBookmarksDialog();
                });

                row.addView(label);
                row.addView(del);
                list.addView(row);
            }
        } catch (Exception ignored) {
        }

        scroll.addView(list);
        root.addView(scroll);

        holder[0] = createDarkDialogBuilder("Bookmarks Manager")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void addBookmark(String title, String url) {
        try {
            JSONArray bms = new JSONArray(prefs.getString(KEY_BOOKMARKS_JSON, "[]"));
            JSONObject obj = new JSONObject();
            obj.put("title", (title == null || title.isEmpty()) ? url : title);
            obj.put("url", url);
            JSONArray next = new JSONArray();
            next.put(obj);
            for (int i = 0; i < bms.length(); i++) {
                JSONObject item = bms.optJSONObject(i);
                if (item != null && !url.equals(item.optString("url"))) {
                    next.put(item);
                }
            }
            prefs.edit().putString(KEY_BOOKMARKS_JSON, next.toString()).apply();
            Toast.makeText(this, "Bookmarked", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    private void deleteBookmarkAt(int idx) {
        try {
            JSONArray bms = new JSONArray(prefs.getString(KEY_BOOKMARKS_JSON, "[]"));
            JSONArray next = new JSONArray();
            for (int i = 0; i < bms.length(); i++) {
                if (i != idx) next.put(bms.get(i));
            }
            prefs.edit().putString(KEY_BOOKMARKS_JSON, next.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void showHistoryDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];
        try {
            JSONArray hist = new JSONArray(prefs.getString(KEY_HISTORY_JSON, "[]"));
            if (hist.length() == 0) {
                TextView empty = new TextView(this);
                empty.setText("No browsing history yet.");
                empty.setTextColor(COLOR_MUTED);
                empty.setPadding(0, dp(8), 0, dp(8));
                list.addView(empty);
            }
            for (int i = 0; i < hist.length(); i++) {
                JSONObject h = hist.optJSONObject(i);
                if (h == null) continue;
                final String url = h.optString("url", "");
                TextView row = new TextView(this);
                row.setText(h.optString("title", url) + "\n" + url);
                row.setTextColor(COLOR_TEXT);
                row.setTextSize(13);
                row.setBackgroundColor(COLOR_CARD);
                row.setPadding(dp(12), dp(8), dp(12), dp(8));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = dp(8);
                row.setLayoutParams(lp);
                row.setOnClickListener(v -> {
                    loadInActiveTab(url);
                    if (holder[0] != null) holder[0].dismiss();
                });
                list.addView(row);
            }
        } catch (Exception ignored) {
        }

        scroll.addView(list);
        root.addView(scroll);

        Button clearBtn = createStyledButton("Clear History", false);
        clearBtn.setOnClickListener(v -> {
            prefs.edit().putString(KEY_HISTORY_JSON, "[]").apply();
            if (holder[0] != null) holder[0].dismiss();
            Toast.makeText(this, "History cleared", Toast.LENGTH_SHORT).show();
        });
        root.addView(clearBtn);

        holder[0] = createDarkDialogBuilder("History")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showDownloadsDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];
        try {
            JSONArray dls = new JSONArray(prefs.getString(KEY_DOWNLOADS_JSON, "[]"));
            if (dls.length() == 0) {
                TextView empty = new TextView(this);
                empty.setText("No downloads recorded yet. Files download to your Android Downloads folder.");
                empty.setTextColor(COLOR_MUTED);
                empty.setPadding(0, dp(8), 0, dp(8));
                list.addView(empty);
            }
            for (int i = 0; i < dls.length(); i++) {
                JSONObject dl = dls.optJSONObject(i);
                if (dl == null) continue;
                TextView row = new TextView(this);
                row.setText(dl.optString("name", "Download") + "\n" + dl.optString("url", ""));
                row.setTextColor(COLOR_TEXT);
                row.setTextSize(12);
                row.setBackgroundColor(COLOR_CARD);
                row.setPadding(dp(12), dp(8), dp(12), dp(8));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = dp(8);
                row.setLayoutParams(lp);
                list.addView(row);
            }
        } catch (Exception ignored) {
        }

        scroll.addView(list);
        root.addView(scroll);

        Button openSysBtn = createStyledButton("Open Android Downloads", true);
        openSysBtn.setOnClickListener(v -> {
            try {
                startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));
            } catch (Exception ignored) {
            }
        });
        root.addView(openSysBtn);

        holder[0] = createDarkDialogBuilder("Downloads")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showPasswordVaultDialog() {
        LinearLayout root = createDarkContainer();
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        final AlertDialog[] holder = new AlertDialog[1];
        Button addBtn = createStyledButton("+ Add Saved Password", true);
        addBtn.setOnClickListener(v -> {
            if (holder[0] != null) holder[0].dismiss();
            showAddVaultEntryDialog();
        });
        root.addView(addBtn);

        try {
            JSONArray entries = new JSONArray(prefs.getString(KEY_VAULT_JSON, "[]"));
            if (entries.length() == 0) {
                TextView empty = new TextView(this);
                empty.setText("Password Vault is empty (saved locally on this device).");
                empty.setTextColor(COLOR_MUTED);
                empty.setPadding(0, dp(10), 0, dp(10));
                list.addView(empty);
            }
            for (int i = 0; i < entries.length(); i++) {
                final int idx = i;
                JSONObject item = entries.optJSONObject(i);
                if (item == null) continue;
                final String pass = item.optString("password", "");
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setBackgroundColor(COLOR_CARD);
                card.setPadding(dp(12), dp(10), dp(12), dp(10));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = dp(8);
                card.setLayoutParams(lp);

                TextView site = new TextView(this);
                site.setText(item.optString("site", "Website") + " (" + item.optString("username", "") + ")");
                site.setTextColor(COLOR_BLUE);
                site.setTextSize(14);

                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                TextView copyBtn = new TextView(this);
                copyBtn.setText("Copy Password   ");
                copyBtn.setTextColor(COLOR_TEXT);
                copyBtn.setOnClickListener(v -> {
                    ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("Password", pass));
                        Toast.makeText(this, "Password copied", Toast.LENGTH_SHORT).show();
                    }
                });
                TextView delBtn = new TextView(this);
                delBtn.setText("Delete");
                delBtn.setTextColor(Color.parseColor("#F87171"));
                delBtn.setOnClickListener(v -> {
                    deleteVaultAt(idx);
                    if (holder[0] != null) holder[0].dismiss();
                    showPasswordVaultDialog();
                });
                row.addView(copyBtn);
                row.addView(delBtn);

                card.addView(site);
                card.addView(row);
                list.addView(card);
            }
        } catch (Exception ignored) {
        }

        scroll.addView(list);
        root.addView(scroll);

        holder[0] = createDarkDialogBuilder("Password Vault")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showAddVaultEntryDialog() {
        LinearLayout root = createDarkContainer();
        final EditText siteInput = new EditText(this);
        siteInput.setHint("Website (e.g. github.com)");
        siteInput.setTextColor(COLOR_TEXT);
        siteInput.setHintTextColor(COLOR_MUTED);
        siteInput.setBackgroundColor(COLOR_CARD);
        siteInput.setPadding(dp(10), dp(10), dp(10), dp(10));

        final EditText userInput = new EditText(this);
        userInput.setHint("Username / Email");
        userInput.setTextColor(COLOR_TEXT);
        userInput.setHintTextColor(COLOR_MUTED);
        userInput.setBackgroundColor(COLOR_CARD);
        userInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams uLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        uLp.topMargin = dp(8);
        userInput.setLayoutParams(uLp);

        final EditText passInput = new EditText(this);
        passInput.setHint("Password");
        passInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        passInput.setTextColor(COLOR_TEXT);
        passInput.setHintTextColor(COLOR_MUTED);
        passInput.setBackgroundColor(COLOR_CARD);
        passInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pLp.topMargin = dp(8);
        passInput.setLayoutParams(pLp);

        root.addView(siteInput);
        root.addView(userInput);
        root.addView(passInput);

        AlertDialog dialog = createDarkDialogBuilder("Save Password")
                .setView(root)
                .setPositiveButton("Save", (d, w) -> {
                    try {
                        JSONArray arr = new JSONArray(prefs.getString(KEY_VAULT_JSON, "[]"));
                        JSONObject obj = new JSONObject();
                        obj.put("site", siteInput.getText().toString().trim());
                        obj.put("username", userInput.getText().toString().trim());
                        obj.put("password", passInput.getText().toString());
                        arr.put(obj);
                        prefs.edit().putString(KEY_VAULT_JSON, arr.toString()).apply();
                    } catch (Exception ignored) {
                    }
                    showPasswordVaultDialog();
                })
                .setNegativeButton("Cancel", (d, w) -> showPasswordVaultDialog())
                .create();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        dialog.show();
    }

    private void deleteVaultAt(int idx) {
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_VAULT_JSON, "[]"));
            JSONArray next = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                if (i != idx) next.put(arr.get(i));
            }
            prefs.edit().putString(KEY_VAULT_JSON, next.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void showAuthDialog() {
        LinearLayout root = createDarkContainer();
        String savedEmail = prefs.getString(KEY_AUTH_EMAIL, "");
        String savedName = prefs.getString(KEY_AUTH_NAME, "");

        final AlertDialog[] holder = new AlertDialog[1];
        if (!savedEmail.isEmpty()) {
            TextView info = new TextView(this);
            info.setText("Signed in as: " + (savedName.isEmpty() ? savedEmail : savedName + " (" + savedEmail + ")"));
            info.setTextColor(COLOR_TEXT);
            info.setTextSize(14);
            root.addView(info);

            Button signOutBtn = createStyledButton("Sign Out", false);
            signOutBtn.setOnClickListener(v -> {
                prefs.edit().remove(KEY_AUTH_EMAIL).remove(KEY_AUTH_NAME).apply();
                refreshControlStripUi();
                if (holder[0] != null) holder[0].dismiss();
                Toast.makeText(this, "Signed out", Toast.LENGTH_SHORT).show();
            });
            root.addView(signOutBtn);

            holder[0] = createDarkDialogBuilder("NORA Account")
                    .setView(root)
                    .setNegativeButton("Close", null)
                    .create();
            if (holder[0].getWindow() != null) {
                holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
            }
            holder[0].show();
            return;
        }

        Button googleBtn = createStyledButton("Sign In with NORA Cloud (External Browser)", true);
        googleBtn.setOnClickListener(v -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://accounts.google.com/")));
                Toast.makeText(this, "Opening Google Sign-In in external browser...", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Could not open external browser", Toast.LENGTH_SHORT).show();
            }
        });
        root.addView(googleBtn);

        final EditText nameInput = new EditText(this);
        nameInput.setHint("Full Name (for Sign Up)");
        nameInput.setTextColor(COLOR_TEXT);
        nameInput.setHintTextColor(COLOR_MUTED);
        nameInput.setBackgroundColor(COLOR_CARD);
        nameInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams nLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nLp.topMargin = dp(10);
        nameInput.setLayoutParams(nLp);

        final EditText emailInput = new EditText(this);
        emailInput.setHint("Email address");
        emailInput.setInputType(InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        emailInput.setTextColor(COLOR_TEXT);
        emailInput.setHintTextColor(COLOR_MUTED);
        emailInput.setBackgroundColor(COLOR_CARD);
        emailInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams eLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        eLp.topMargin = dp(8);
        emailInput.setLayoutParams(eLp);

        final EditText passInput = new EditText(this);
        passInput.setHint("Password");
        passInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        passInput.setTextColor(COLOR_TEXT);
        passInput.setHintTextColor(COLOR_MUTED);
        passInput.setBackgroundColor(COLOR_CARD);
        passInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pLp.topMargin = dp(8);
        passInput.setLayoutParams(pLp);

        root.addView(nameInput);
        root.addView(emailInput);
        root.addView(passInput);

        Button signInBtn = createStyledButton("Sign In / Create Account", true);
        signInBtn.setOnClickListener(v -> {
            String email = emailInput.getText().toString().trim();
            String pass = passInput.getText().toString();
            String name = nameInput.getText().toString().trim();
            if (email.isEmpty() || !email.contains("@") || pass.length() < 4) {
                Toast.makeText(this, "Enter a valid email and password (4+ chars)", Toast.LENGTH_SHORT).show();
                return;
            }
            prefs.edit()
                    .putString(KEY_AUTH_EMAIL, email)
                    .putString(KEY_AUTH_NAME, name.isEmpty() ? email.split("@")[0] : name)
                    .apply();
            refreshControlStripUi();
            if (holder[0] != null) holder[0].dismiss();
            Toast.makeText(this, "Signed in on this device as " + email, Toast.LENGTH_SHORT).show();
        });
        root.addView(signInBtn);

        holder[0] = createDarkDialogBuilder("Sign In / Sign Up")
                .setView(root)
                .setNegativeButton("Cancel", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private void showSettingsDialog() {
        ScrollView scroll = new ScrollView(this);
        LinearLayout root = createDarkContainer();

        Button engineBtn = createStyledButton("Default Search Engine: " + formatEngineLabel(prefs.getString(KEY_SEARCH_ENGINE, "nora")), false);
        engineBtn.setOnClickListener(v -> {
            String[] engineKeys = new String[]{"nora", "google", "duckduckgo", "bing", "wikipedia"};
            String[] engineLabels = new String[]{"NORA Engine", "Standard Web Search", "DuckDuckGo", "Bing", "Wikipedia"};
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("Default Search Engine")
                    .setItems(engineLabels, (d, idx) -> {
                        prefs.edit().putString(KEY_SEARCH_ENGINE, engineKeys[idx]).apply();
                        engineBtn.setText("Default Search Engine: " + engineLabels[idx]);
                    })
                    .show();
        });
        root.addView(engineBtn);

        Switch themeSwitch = new Switch(this);
        themeSwitch.setText("Dark Theme (#0B1020)");
        themeSwitch.setTextColor(COLOR_TEXT);
        themeSwitch.setPadding(0, dp(10), 0, dp(6));
        themeSwitch.setChecked(prefs.getBoolean(KEY_DARK_THEME, true));
        themeSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            prefs.edit().putBoolean(KEY_DARK_THEME, isChecked).apply();
            applyThemeUi();
        });
        root.addView(themeSwitch);

        Switch adSwitch = new Switch(this);
        adSwitch.setText("Built-in Ad & Popup Blocker");
        adSwitch.setTextColor(COLOR_TEXT);
        adSwitch.setPadding(0, dp(6), 0, dp(6));
        adSwitch.setChecked(isAdBlockEnabled());
        adSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            prefs.edit().putBoolean(KEY_ADBLOCK_ENABLED, isChecked).apply();
            refreshControlStripUi();
        });
        root.addView(adSwitch);

        Switch imgSwitch = new Switch(this);
        imgSwitch.setText("Load Website Images");
        imgSwitch.setTextColor(COLOR_TEXT);
        imgSwitch.setPadding(0, dp(6), 0, dp(6));
        imgSwitch.setChecked(prefs.getBoolean(KEY_LOAD_IMAGES, true));
        imgSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            prefs.edit().putBoolean(KEY_LOAD_IMAGES, isChecked).apply();
            for (BrowserTab tab : tabs) {
                tab.webView.getSettings().setLoadsImagesAutomatically(isChecked);
                tab.webView.getSettings().setBlockNetworkImage(!isChecked);
            }
        });
        root.addView(imgSwitch);

        Switch sameTabSwitch = new Switch(this);
        sameTabSwitch.setText("Same-Tab Link Protection");
        sameTabSwitch.setTextColor(COLOR_TEXT);
        sameTabSwitch.setPadding(0, dp(6), 0, dp(10));
        sameTabSwitch.setChecked(isSameTabProtectionEnabled());
        sameTabSwitch.setOnCheckedChangeListener((buttonView, isChecked) ->
                prefs.edit().putBoolean(KEY_SAME_TAB_PROTECT, isChecked).apply());
        root.addView(sameTabSwitch);

        Button defaultBrowserBtn = createStyledButton("Set NORA as Default Browser", false);
        defaultBrowserBtn.setOnClickListener(v -> {
            try {
                startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS));
                Toast.makeText(this, "Select NORA Browser in Default Apps", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Open Android Settings > Apps > Default browser", Toast.LENGTH_SHORT).show();
            }
        });
        root.addView(defaultBrowserBtn);

        Button zoomSettingBtn = createStyledButton("Accessibility Default Zoom: " + zoomPercent + "%", false);
        zoomSettingBtn.setOnClickListener(v -> {
            String[] zooms = new String[]{"80%", "90%", "100%", "110%", "125%", "150%"};
            int[] zoomVals = new int[]{80, 90, 100, 110, 125, 150};
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("Default Page Zoom")
                    .setItems(zooms, (d, idx) -> {
                        updateZoom(zoomVals[idx]);
                        zoomSettingBtn.setText("Accessibility Default Zoom: " + zooms[idx]);
                    })
                    .show();
        });
        root.addView(zoomSettingBtn);

        Button clearDataBtn = createStyledButton("Clear Browsing Data / Cache", false);
        clearDataBtn.setOnClickListener(v -> {
            for (BrowserTab tab : tabs) {
                tab.webView.clearCache(true);
            }
            CookieManager.getInstance().removeAllCookies(null);
            prefs.edit().putString(KEY_HISTORY_JSON, "[]").apply();
            Toast.makeText(this, "Cache, cookies, and history cleared", Toast.LENGTH_SHORT).show();
        });
        root.addView(clearDataBtn);

        Button gmailFeedbackBtn = createStyledButton("Send Feedback via Webmail", true);
        gmailFeedbackBtn.setOnClickListener(v -> {
            String gmailUrl = "https://mail.google.com/mail/?view=cm&fs=1&to=aaduverma55@gmail.com&su="
                    + Uri.encode("NORA Browser Android Feedback")
                    + "&body=" + Uri.encode("NORA Browser की समस्या यह है:\nDevice: Android\nDescribe your issue:\n");
            loadInActiveTab(gmailUrl);
            Toast.makeText(this, "Opening Webmail compose for aaduverma55@gmail.com", Toast.LENGTH_SHORT).show();
        });
        root.addView(gmailFeedbackBtn);

        Button feedbackBtn = createStyledButton("Open Default Mail App (aaduverma55@gmail.com)", false);
        feedbackBtn.setOnClickListener(v -> {
            Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:aaduverma55@gmail.com"));
            intent.putExtra(Intent.EXTRA_SUBJECT, "NORA Browser Android Feedback");
            try {
                startActivity(intent);
            } catch (Exception e) {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("NORA Support", "aaduverma55@gmail.com"));
                }
                Toast.makeText(this, "Copied aaduverma55@gmail.com", Toast.LENGTH_SHORT).show();
            }
        });
        root.addView(feedbackBtn);

        TextView about = new TextView(this);
        about.setText("\nNORA Browser Mobile\nCreated by Aditya Verma\nSupport: aaduverma55@gmail.com");
        about.setTextColor(COLOR_MUTED);
        about.setTextSize(13);
        root.addView(about);

        scroll.addView(root);
        showStyledDarkDialog("Settings", scroll);
    }

    private static String formatEngineLabel(String key) {
        if ("nora".equals(key)) return "NORA Engine";
        if ("google".equals(key)) return "Google";
        if ("bing".equals(key)) return "Bing";
        if ("wikipedia".equals(key)) return "Wikipedia";
        return "DuckDuckGo";
    }

    private void showNoraAiModeDialog() {
        LinearLayout root = createDarkContainer();
        final AlertDialog[] holder = new AlertDialog[1];

        BrowserTab active = getActiveTab();
        String activeTitle = (active != null && active.title != null) ? active.title : "NORA Home";
        String activeUrl = (active != null && active.url != null) ? active.url : HOME_URL;

        TextView intro = new TextView(this);
        intro.setText("Ask NORA AI a question, summarize the active page, or launch a NORA Engine search.");
        intro.setTextColor(COLOR_MUTED);
        intro.setTextSize(13);
        root.addView(intro);

        final String[] voiceKeys = new String[]{"voice2", "voice1", "voice3", "voice4"};
        final String[] voiceLabels = new String[]{"1. Male (Indian Male)", "2. Female (Indian Female)", "3. Haryanvi (Desi Tone)", "4. Warm Neural"};
        String curVoice = prefs.getString(KEY_AI_VOICE, "voice2");
        final Button voiceBtn = createStyledButton("AI Voice: " + formatVoiceLabel(curVoice), false);
        voiceBtn.setOnClickListener(v -> {
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("Select NORA AI Voice")
                    .setItems(voiceLabels, (d, idx) -> {
                        prefs.edit().putString(KEY_AI_VOICE, voiceKeys[idx]).apply();
                        voiceBtn.setText("AI Voice: " + voiceLabels[idx]);
                        String sample = "voice3".equals(voiceKeys[idx])
                                ? "राम राम भाई! मैं NORA AI बोल रया हूँ।"
                                : "Hello, this is NORA AI speaking with " + voiceLabels[idx] + ".";
                        speakWithSelectedVoice(sample);
                    })
                    .show();
        });
        root.addView(voiceBtn);

        ScrollView scroll = new ScrollView(this);
        final LinearLayout chatBox = new LinearLayout(this);
        chatBox.setOrientation(LinearLayout.VERTICAL);
        chatBox.setPadding(0, dp(8), 0, dp(8));
        scroll.addView(chatBox);
        LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(150));
        sLp.topMargin = dp(8);
        scroll.setLayoutParams(sLp);
        root.addView(scroll);

        final String HISTORY_KEY = "nora_ai_history_json";
        final String ACTIVE_ID_KEY = "nora_ai_active_id";
        final Runnable renderActiveChat = () -> {
            chatBox.removeAllViews();
            try {
                org.json.JSONArray arr = new org.json.JSONArray(prefs.getString(HISTORY_KEY, "[]"));
                String aid = prefs.getString(ACTIVE_ID_KEY, "");
                org.json.JSONObject target = null;
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject obj = arr.optJSONObject(i);
                    if (obj != null && aid.equals(obj.optString("id"))) {
                        target = obj;
                        break;
                    }
                }
                if (target == null && arr.length() > 0 && !aid.isEmpty()) {
                    target = arr.optJSONObject(0);
                }
                if (target != null) {
                    org.json.JSONArray msgs = target.optJSONArray("messages");
                    if (msgs != null) {
                        for (int m = 0; m < msgs.length(); m++) {
                            org.json.JSONObject msg = msgs.optJSONObject(m);
                            if (msg == null) continue;
                            TextView tv = new TextView(this);
                            String role = msg.optString("role", "You");
                            tv.setText(role + ": " + msg.optString("text", ""));
                            tv.setTextColor("NORA AI".equals(role) ? COLOR_BLUE : COLOR_TEXT);
                            tv.setPadding(dp(8), dp(4), dp(8), dp(4));
                            chatBox.addView(tv);
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        };
        renderActiveChat.run();

        LinearLayout histRow = new LinearLayout(this);
        histRow.setOrientation(LinearLayout.HORIZONTAL);
        Button newChatBtn = createStyledButton("New Chat", false);
        LinearLayout.LayoutParams hLp1 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        hLp1.rightMargin = dp(6);
        newChatBtn.setLayoutParams(hLp1);
        newChatBtn.setOnClickListener(v -> {
            stopTts();
            prefs.edit().putString(ACTIVE_ID_KEY, "").apply();
            chatBox.removeAllViews();
        });
        Button histBtn = createStyledButton("History", false);
        LinearLayout.LayoutParams hLp2 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        histBtn.setLayoutParams(hLp2);
        histBtn.setOnClickListener(v -> {
            try {
                final org.json.JSONArray arr = new org.json.JSONArray(prefs.getString(HISTORY_KEY, "[]"));
                if (arr.length() == 0) {
                    Toast.makeText(this, "No past AI chats yet", Toast.LENGTH_SHORT).show();
                    return;
                }
                final String[] titles = new String[arr.length() + 1];
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject obj = arr.optJSONObject(i);
                    titles[i] = (i + 1) + ". " + (obj != null ? obj.optString("title", "Chat") : "Chat");
                }
                titles[arr.length()] = "Clear All History";
                createDarkDialogBuilder("NORA AI Chat History")
                        .setItems(titles, (d, idx) -> {
                            if (idx == arr.length()) {
                                prefs.edit().putString(HISTORY_KEY, "[]").putString(ACTIVE_ID_KEY, "").apply();
                                chatBox.removeAllViews();
                                Toast.makeText(this, "AI chat history cleared", Toast.LENGTH_SHORT).show();
                            } else {
                                org.json.JSONObject picked = arr.optJSONObject(idx);
                                if (picked != null) {
                                    prefs.edit().putString(ACTIVE_ID_KEY, picked.optString("id")).apply();
                                    renderActiveChat.run();
                                }
                            }
                        })
                        .setNegativeButton("Close", null)
                        .show();
            } catch (Exception ignored) {
            }
        });
        histRow.addView(newChatBtn);
        histRow.addView(histBtn);
        root.addView(histRow);

        final EditText promptInput = new EditText(this);
        promptInput.setHint("Ask NORA AI anything...");
        promptInput.setTextColor(COLOR_TEXT);
        promptInput.setHintTextColor(COLOR_MUTED);
        promptInput.setBackgroundColor(COLOR_CARD);
        promptInput.setPadding(dp(10), dp(10), dp(10), dp(10));
        root.addView(promptInput);

        final Runnable addReply = () -> {
            String q = promptInput.getText().toString().trim();
            if (q.isEmpty()) return;
            TextView userTv = new TextView(this);
            userTv.setText("You: " + q);
            userTv.setTextColor(COLOR_TEXT);
            userTv.setPadding(dp(8), dp(6), dp(8), dp(2));
            chatBox.addView(userTv);

            String reply;
            if (isNativeImageRequest(q)) {
                String cleanPrompt = q.replaceAll("(?i)^(please\\s+)?(create|generate|make|draw|paint|sketch|render|design)\\s+(me\\s+)?(an?\\s+)?(image|picture|photo|pic|drawing|sketch|illustration)\\s*(of|showing|with)?\\s*", "").trim();
                if (cleanPrompt.isEmpty()) cleanPrompt = q;
                boolean isHi = q.matches(".*[\\u0900-\\u097F].*") || q.toLowerCase().matches(".*\\b(hindi|bnao|banao|tasveer|chitra|dikhao)\\b.*");
                reply = isHi ? ("आपके निर्देश के अनुसार इमेज तैयार है: " + cleanPrompt) : ("Generated image for: " + cleanPrompt);

                final android.widget.ImageView iv = new android.widget.ImageView(this);
                LinearLayout.LayoutParams ivLp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(180));
                ivLp.topMargin = dp(4);
                ivLp.bottomMargin = dp(4);
                iv.setLayoutParams(ivLp);
                iv.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
                iv.setBackgroundColor(0xFFFFFFFF);
                chatBox.addView(iv);
                loadNativeChatImageIntoView(iv, cleanPrompt);
            } else {
                reply = buildNativeAiReply(q, activeTitle, activeUrl);
            }
            TextView aiTv = new TextView(this);
            aiTv.setText("NORA AI: " + reply);
            aiTv.setTextColor(COLOR_BLUE);
            aiTv.setPadding(dp(8), dp(2), dp(8), dp(8));
            chatBox.addView(aiTv);

            try {
                org.json.JSONArray arr = new org.json.JSONArray(prefs.getString(HISTORY_KEY, "[]"));
                String aid = prefs.getString(ACTIVE_ID_KEY, "");
                org.json.JSONObject sess = null;
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject obj = arr.optJSONObject(i);
                    if (obj != null && aid.equals(obj.optString("id"))) {
                        sess = obj;
                        break;
                    }
                }
                if (sess == null) {
                    aid = "chat_" + System.currentTimeMillis();
                    sess = new org.json.JSONObject();
                    sess.put("id", aid);
                    sess.put("title", q.length() > 42 ? q.substring(0, 42) : q);
                    sess.put("messages", new org.json.JSONArray());
                    org.json.JSONArray next = new org.json.JSONArray();
                    next.put(sess);
                    for (int i = 0; i < Math.min(arr.length(), 30); i++) next.put(arr.get(i));
                    arr = next;
                    prefs.edit().putString(ACTIVE_ID_KEY, aid).apply();
                }
                org.json.JSONArray msgs = sess.optJSONArray("messages");
                if (msgs == null) {
                    msgs = new org.json.JSONArray();
                    sess.put("messages", msgs);
                }
                msgs.put(new org.json.JSONObject().put("role", "You").put("text", q));
                msgs.put(new org.json.JSONObject().put("role", "NORA AI").put("text", reply));
                prefs.edit().putString(HISTORY_KEY, arr.toString()).apply();
            } catch (Exception ignored) {
            }

            speakWithSelectedVoice(reply);
            promptInput.setText("");
        };

        Button askBtn = createStyledButton("Ask NORA AI", true);
        askBtn.setOnClickListener(v -> addReply.run());
        root.addView(askBtn);

        Button summarizeBtn = createStyledButton("Summarize Current Page", false);
        summarizeBtn.setOnClickListener(v -> {
            promptInput.setText("Summarize current page");
            addReply.run();
        });
        root.addView(summarizeBtn);

        Button searchBtn = createStyledButton("Search with NORA Engine", false);
        searchBtn.setOnClickListener(v -> {
            String q = promptInput.getText().toString().trim();
            if (q.isEmpty()) q = activeTitle;
            loadInActiveTab(buildSearchUrl(q));
            if (holder[0] != null) holder[0].dismiss();
        });
        root.addView(searchBtn);

        holder[0] = createDarkDialogBuilder("NORA AI Mode")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        if (holder[0].getWindow() != null) {
            holder[0].getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG_DARK));
        }
        holder[0].show();
    }

    private class NORAWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (isAdBlockEnabled() && request != null && request.getUrl() != null) {
                String url = request.getUrl().toString();
                if (!request.isForMainFrame() && AdBlocker.isAdUrl(url)) {
                    blockedCount.incrementAndGet();
                    runOnUiThread(() -> refreshControlStripUi());
                    return AdBlocker.emptyResponse();
                }
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request == null || request.getUrl() == null) {
                return false;
            }
            String url = request.getUrl().toString();
            if (url.startsWith("mailto:") || url.startsWith("tel:") || url.startsWith("https://mail.google.com")) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
                return true;
            }
            if (isAdBlockEnabled() && (AdBlocker.isAdUrl(url) || (!request.hasGesture() && isDecoyGooglePopup(view.getUrl(), url)))) {
                blockedCount.incrementAndGet();
                refreshControlStripUi();
                return true;
            }
            lastMainNavigationMs = System.currentTimeMillis();
            return false;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            lastMainNavigationMs = System.currentTimeMillis();
            view.setBackgroundColor(getSurfaceColor());
            view.setVisibility(View.VISIBLE);
            view.setAlpha(1.0f);
            view.postInvalidateOnAnimation();
            BrowserTab tab = findTabByWebView(view);
            if (tab != null) {
                tab.url = url;
                if (tab == getActiveTab()) {
                    syncToolbarWithTab(tab);
                }
            }
            if (progressBar != null && view == getActiveWebView()) {
                progressBar.setVisibility(View.VISIBLE);
                progressBar.setProgress(15);
            }
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            super.onPageCommitVisible(view, url);
            view.setVisibility(View.VISIBLE);
            view.setAlpha(1.0f);
            if (isAdBlockEnabled()) {
                view.evaluateJavascript(AdBlocker.COSMETIC_BLOCK_JS, null);
                if (url != null && url.toLowerCase().contains("youtube.com")) {
                    view.evaluateJavascript(AdBlocker.YOUTUBE_AD_SKIPPER_JS, null);
                }
            }
            view.invalidate();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.setVisibility(View.VISIBLE);
            view.setAlpha(1.0f);
            if (isAdBlockEnabled()) {
                view.evaluateJavascript(AdBlocker.COSMETIC_BLOCK_JS, null);
                if (url != null && url.toLowerCase().contains("youtube.com")) {
                    view.evaluateJavascript(AdBlocker.YOUTUBE_AD_SKIPPER_JS, null);
                }
            }
            view.postInvalidateOnAnimation();
            BrowserTab tab = findTabByWebView(view);
            if (tab != null) {
                tab.url = url;
                String pageTitle = view.getTitle();
                if (pageTitle != null && !pageTitle.startsWith("data:")) {
                    tab.title = pageTitle;
                }
                if (tab == getActiveTab()) {
                    syncToolbarWithTab(tab);
                }
                recordHistory(url, tab.title);
            }
            if (progressBar != null && view == getActiveWebView()) {
                progressBar.setVisibility(View.GONE);
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            String lastUrl = (view != null && view.getUrl() != null) ? view.getUrl() : HOME_URL;
            if (view != null) {
                view.post(() -> {
                    view.setBackgroundColor(getSurfaceColor());
                    view.loadUrl(lastUrl);
                });
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request == null || !request.isForMainFrame()) {
                return;
            }
            if (progressBar != null) {
                progressBar.setVisibility(View.GONE);
            }
            String failingUrl = request.getUrl() != null ? request.getUrl().toString() : HOME_URL;
            String desc = error != null && error.getDescription() != null
                    ? error.getDescription().toString()
                    : "Connection failed";
            int code = error != null ? error.getErrorCode() : -1;
            String html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
                    + "<style>body{margin:0;background:#0B1020;color:#F8FAFC;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;}"
                    + ".card{background:#151E32;border:1px solid #334155;border-radius:16px;padding:22px;max-width:420px;width:100%;}"
                    + "h2{margin:0 0 8px;font-size:18px;}p{color:#94A3B8;font-size:13px;word-break:break-word;}"
                    + ".btn{background:#38BDF8;color:#04121F;border:none;border-radius:10px;padding:10px 16px;font-weight:700;margin-right:8px;}"
                    + ".btn2{background:#1E293B;color:#F8FAFC;border:none;border-radius:10px;padding:10px 16px;font-weight:600;}</style></head><body>"
                    + "<div class='card'><h2>Page could not be loaded</h2><p>" + android.text.TextUtils.htmlEncode(failingUrl)
                    + "</p><p>" + android.text.TextUtils.htmlEncode(desc) + " (" + code + ")</p>"
                    + "<button class='btn' onclick=\"location.href='" + failingUrl.replace("'", "%27") + "'\">Retry</button>"
                    + "<button class='btn2' onclick=\"location.href='" + HOME_URL + "'\">NORA Home</button></div></body></html>";
            view.loadDataWithBaseURL(failingUrl, html, "text/html", "UTF-8", failingUrl);
        }
    }

    private class NORAWebChromeClient extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            super.onProgressChanged(view, newProgress);
            if (view != getActiveWebView()) return;
            if (progressBar != null) {
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                }
            }
        }

        @Override
        public void onReceivedTitle(WebView view, String title) {
            super.onReceivedTitle(view, title);
            BrowserTab tab = findTabByWebView(view);
            if (tab != null && title != null && !title.startsWith("data:")) {
                tab.title = title;
            }
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            if (!isUserGesture) {
                return false;
            }
            long now = System.currentTimeMillis();
            if ((now - lastMainNavigationMs) < 1500L || (now - lastPopupAttemptMs) < 1500L) {
                return false;
            }
            WebView.HitTestResult result = view.getHitTestResult();
            if (result != null && result.getExtra() != null) {
                String targetUrl = result.getExtra();
                if (isAdBlockEnabled() && (AdBlocker.isAdUrl(targetUrl) || isDecoyGooglePopup(view.getUrl(), targetUrl))) {
                    blockedCount.incrementAndGet();
                    refreshControlStripUi();
                    return false;
                }
                lastPopupAttemptMs = now;
                lastMainNavigationMs = now;
                if (isSameTabProtectionEnabled()) {
                    view.loadUrl(targetUrl);
                } else {
                    createNewTab(targetUrl, true);
                }
                return false;
            }
            return false;
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(() -> request.grant(request.getResources()));
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin,
                GeolocationPermissions.Callback callback) {
            callback.invoke(origin, true, false);
        }
    }

    private static boolean isDecoyGooglePopup(String currentUrl, String targetUrl) {
        if (targetUrl == null) return false;
        Uri targetUri = Uri.parse(targetUrl);
        String targetHost = targetUri.getHost();
        if (targetHost == null) return false;
        String tLower = targetHost.toLowerCase();
        boolean isGoogleTarget = tLower.equals("google.com") || tLower.endsWith(".google.com");
        if (!isGoogleTarget) return false;
        if (currentUrl == null || !currentUrl.startsWith("http")) return true;
        String curHost = Uri.parse(currentUrl).getHost();
        if (curHost == null) return true;
        String cLower = curHost.toLowerCase();
        return !(cLower.equals("google.com") || cLower.endsWith(".google.com"));
    }

    private static boolean isNativeImageRequest(String q) {
        if (q == null || q.trim().isEmpty()) return false;
        String lower = q.toLowerCase();
        if (lower.matches(".*\\b(what is in|analyze|explain|summarize)\\b.*")) return false;
        return lower.matches(".*\\b(create|generate|make|draw|paint|sketch|render|design)\\b.*\\b(image|picture|photo|pic|drawing|sketch|illustration|logo|wallpaper|portrait|art)\\b.*")
                || q.matches(".*(तस्वीर|फोटो|इमेज|चित्र).*(बनाओ|बनाएं|बनाना|दिखाओ).*")
                || lower.matches(".*\\b(image|photo|pic|tasveer|chitra|logo)\\s*(bnao|banao|bana\\s*do|dikhao|draw\\s*karo)\\b.*");
    }

    private void loadNativeChatImageIntoView(final android.widget.ImageView iv, final String prompt) {
        new Thread(() -> {
            android.graphics.Bitmap bmp = null;
            try {
                String urlStr = "https://image.pollinations.ai/prompt/" + java.net.URLEncoder.encode(prompt, "UTF-8") + "?width=512&height=512&nologo=true&enhance=false";
                java.net.HttpURLConnection conn = (java.net.HttpURLConnection) new java.net.URL(urlStr).openConnection();
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(7000);
                conn.setRequestProperty("User-Agent", "NORABrowser/1.0");
                if (conn.getResponseCode() == 200) {
                    try (java.io.InputStream is = conn.getInputStream()) {
                        bmp = android.graphics.BitmapFactory.decodeStream(is);
                    }
                }
                conn.disconnect();
            } catch (Exception ignored) {
            }
            if (bmp == null) {
                bmp = android.graphics.Bitmap.createBitmap(320, 320, android.graphics.Bitmap.Config.ARGB_8888);
                android.graphics.Canvas canvas = new android.graphics.Canvas(bmp);
                String lower = prompt.toLowerCase();
                int bg = lower.contains("black background") ? 0xFF111827 : 0xFFFFFFFF;
                int fg = lower.contains("white ") && bg != 0xFFFFFFFF ? 0xFFF8FAFC : 0xFF111827;
                if (lower.contains("red")) fg = 0xFFDC2626;
                else if (lower.contains("blue")) fg = 0xFF2563EB;
                else if (lower.contains("green")) fg = 0xFF16A34A;
                canvas.drawColor(bg);
                android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
                p.setColor(fg);
                canvas.drawCircle(160, 160, 64, p);
            }
            final android.graphics.Bitmap finalBmp = bmp;
            runOnUiThread(() -> iv.setImageBitmap(finalBmp));
        }).start();
    }

    private static String buildNativeAiReply(String q, String activeTitle, String activeUrl) {
        String lower = q.toLowerCase();
        boolean wantsHaryanvi = lower.matches(".*\\b(haryanvi|ke haal|ghana|mahra|tane|ram ram|tau)\\b.*");
        boolean wantsHindi = wantsHaryanvi || q.matches(".*[\\u0900-\\u097F].*")
                || lower.matches(".*\\b(hindi|mujse|mujhse|baat kro|baat karo|bolo|batao|samjhao|kaise ho|kya hai|madad)\\b.*");
        if (wantsHaryanvi) {
            return "राम-राम भाई! समझ गया — \"" + q + "\" के बारे में पूछ रये हो। लाइव ऑप्शन देखने खातर Search with NORA Engine दबाओ!";
        }
        if (wantsHindi) {
            if (lower.contains("note") || q.contains("नोट")) {
                return "आप 3-डॉट्स मेनू से नोटिंग विंडो खोलकर अपने नोट्स सेव कर सकते हो।";
            }
            return "हाय दोस्त! \"" + q + "\" के सही जवाब और लाइव जानकारी के लिए नीचे Search with NORA Engine पर टैप करो।";
        }
        if (lower.contains("summar") || lower.contains("page")) {
            return "Active page: " + activeTitle + " (" + activeUrl + "). Tap 'Search with NORA Engine' for live context.";
        }
        if (lower.contains("note")) {
            return "Open Noting Window from the 3-dots menu to save private notes on this device.";
        }
        return "Hey! Got \"" + q + "\" — tap 'Search with NORA Engine' below for live results.";
    }

    private static String formatVoiceLabel(String key) {
        if ("voice2".equals(key)) return "1. Male (Indian Male)";
        if ("voice3".equals(key)) return "3. Haryanvi (Desi Tone)";
        if ("voice4".equals(key)) return "4. Warm Neural";
        return "2. Female (Indian Female)";
    }

    private void speakWithSelectedVoice(String rawText) {
        String key = prefs.getString(KEY_AI_VOICE, "voice2");
        float pitch = 1.08f;
        float rate = 1.20f;
        String lang = "en-IN";
        if ("voice2".equals(key)) { pitch = 0.90f; rate = 1.18f; }
        else if ("voice3".equals(key)) { pitch = 0.86f; rate = 1.15f; lang = "hi-IN"; }
        else if ("voice4".equals(key)) { pitch = 0.98f; rate = 1.18f; }
        if (rawText != null && (rawText.matches(".*[\\u0900-\\u097F].*")
                || rawText.toLowerCase().matches(".*\\b(namaste|kaise|kya|hai|bhai|ram ram|hindi|madad)\\b.*"))) {
            lang = "hi-IN";
        }
        speakTts(rawText, pitch, rate, lang);
    }

    private void speakTts(String rawText, float pitch, float rate, String lang) {
        if (!ttsReady || tts == null || rawText == null) return;
        String clean = rawText
                .replaceAll("!\\[([^\\]]*)\\]\\([^)\\s]+\\)", "$1 ")
                .replaceAll("【[^】]*】", " ")
                .replaceAll("data:image/[^\\s)]+", " ")
                .replaceAll("https?://\\S+", " ")
                .replaceAll("<[^>]+>", " ")
                .replaceAll("[#*_~>`|{}\\[\\]]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (clean.isEmpty()) return;
        try {
            java.util.Locale loc = (lang != null && lang.startsWith("hi"))
                    ? new java.util.Locale("hi", "IN")
                    : java.util.Locale.ENGLISH;
            int avail = tts.isLanguageAvailable(loc);
            if (avail < TextToSpeech.LANG_AVAILABLE) {
                loc = java.util.Locale.ENGLISH;
            }
            tts.setLanguage(loc);
            tts.setPitch(pitch);
            tts.setSpeechRate(Math.max(1.05f, rate));
            String[] sentences = clean.split("(?<=[.!?\\u0964])\\s+");
            StringBuilder block = new StringBuilder();
            boolean first = true;
            for (String s : sentences) {
                String trimmed = s.trim();
                if (trimmed.isEmpty()) continue;
                if (block.length() + trimmed.length() + 1 > 280 && block.length() > 0) {
                    int mode = first ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    tts.speak(block.toString(), mode, null, "nora_utt_" + System.nanoTime());
                    first = false;
                    block.setLength(0);
                }
                if (block.length() > 0) block.append(' ');
                block.append(trimmed);
            }
            if (block.length() > 0) {
                int mode = first ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                tts.speak(block.toString(), mode, null, "nora_utt_" + System.nanoTime());
            }
        } catch (Exception e) {
            final String errMsg = e.getMessage() != null ? e.getMessage() : "TTS error";
            runOnUiThread(() -> Toast.makeText(this, "TTS Error: " + errMsg, Toast.LENGTH_SHORT).show());
        }
    }

    private void stopTts() {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) {}
        }
    }

    private static class NoraAndroidBridge {
        private final MainActivity activity;

        NoraAndroidBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public String speakText(String text, float pitch, float rate, String lang) {
            if (activity == null) return "ERR: No activity";
            if (!activity.ttsReady || activity.tts == null) return "ERR: Android TTS not ready";
            activity.runOnUiThread(() -> activity.speakTts(text, pitch, rate, lang));
            return "OK";
        }

        @JavascriptInterface
        public void stopSpeech() {
            if (activity != null) {
                activity.runOnUiThread(activity::stopTts);
            }
        }
        private static final Pattern DDG_LINK_PATTERN = Pattern.compile(
                "<a[^>]*class=\"[^\"]*result__a[^\"]*\"[^>]*href=\"([^\"]+)\"[^>]*>(.*?)</a>",
                Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
        private static final Pattern DDG_SNIPPET_PATTERN = Pattern.compile(
                "<a[^>]*class=\"[^\"]*result__snippet[^\"]*\"[^>]*>(.*?)</a>",
                Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

        @JavascriptInterface
        public String searchWeb(String query) {
            JSONArray out = new JSONArray();
            if (query == null || query.trim().isEmpty()) {
                return "[]";
            }
            String q = query.trim();

            // 1. Live Web Search via DuckDuckGo HTML Lite (returns real web links/snippets for any query)
            try {
                String ddgUrl = "https://html.duckduckgo.com/html/?q=" + URLEncoder.encode(q, StandardCharsets.UTF_8.name());
                String html = fetchUrlText(ddgUrl);
                if (html != null && !html.isEmpty()) {
                    Matcher lm = DDG_LINK_PATTERN.matcher(html);
                    Matcher sm = DDG_SNIPPET_PATTERN.matcher(html);
                    while (lm.find() && out.length() < 10) {
                        String rawHref = lm.group(1);
                        String title = stripHtml(lm.group(2));
                        String snippet = sm.find() ? stripHtml(sm.group(1)) : "";
                        String targetUrl = decodeDdgRedirect(rawHref);
                        if (!title.isEmpty() && targetUrl.startsWith("http")) {
                            JSONObject row = new JSONObject();
                            row.put("title", title);
                            row.put("url", targetUrl);
                            row.put("snippet", snippet);
                            out.put(row);
                        }
                    }
                }
            } catch (Exception ignored) {
            }

            // 2. Fallback / Supplement via Wikipedia Search API if needed
            if (out.length() < 3) {
                try {
                    String apiUrl = "https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=6&srsearch="
                            + URLEncoder.encode(q, StandardCharsets.UTF_8.name())
                            + "&format=json";
                    String raw = fetchUrlText(apiUrl);
                    if (raw != null && !raw.isEmpty()) {
                        JSONObject json = new JSONObject(raw);
                        JSONObject qObj = json.optJSONObject("query");
                        JSONArray hits = qObj != null ? qObj.optJSONArray("search") : null;
                        if (hits != null) {
                            for (int i = 0; i < hits.length(); i++) {
                                JSONObject h = hits.optJSONObject(i);
                                if (h == null) continue;
                                String title = h.optString("title", "");
                                String snippet = stripHtml(h.optString("snippet", ""));
                                String pageUrl = "https://en.m.wikipedia.org/wiki/" + URLEncoder.encode(title.replace(" ", "_"), StandardCharsets.UTF_8.name());
                                JSONObject row = new JSONObject();
                                row.put("title", title);
                                row.put("url", pageUrl);
                                row.put("snippet", snippet);
                                out.put(row);
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
            }

            return out.toString();
        }

        private static String fetchUrlText(String targetUrl) throws Exception {
            HttpURLConnection conn = (HttpURLConnection) new URL(targetUrl).openConnection();
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(7000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36");
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append('\n');
                }
                return sb.toString();
            }
        }

        private static String decodeDdgRedirect(String href) {
            if (href == null) return "";
            String clean = href.replace("&amp;", "&");
            if (clean.startsWith("//")) clean = "https:" + clean;
            int idx = clean.indexOf("uddg=");
            if (idx != -1) {
                String encoded = clean.substring(idx + 5);
                int amp = encoded.indexOf('&');
                if (amp != -1) encoded = encoded.substring(0, amp);
                try {
                    return URLDecoder.decode(encoded, StandardCharsets.UTF_8.name());
                } catch (Exception ignored) {
                }
            }
            return clean;
        }

        private static String stripHtml(String s) {
            if (s == null) return "";
            return s.replaceAll("<[^>]+>", "")
                    .replace("&amp;", "&")
                    .replace("&quot;", "\"")
                    .replace("&#39;", "'")
                    .replace("&lt;", "<")
                    .replace("&gt;", ">")
                    .replaceAll("\\s+", " ")
                    .trim();
        }
    }

    @Override
    public void onBackPressed() {
        WebView wv = getActiveWebView();
        if (wv != null && wv.canGoBack()) {
            wv.goBack();
        } else if (tabs.size() > 1) {
            closeTab(activeTabIndex);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            // Reserved for file chooser extensions
        }
    }
}
