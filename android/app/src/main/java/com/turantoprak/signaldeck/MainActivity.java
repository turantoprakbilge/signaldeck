package com.turantoprak.signaldeck;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String PREFS_NAME = "sd_native_prefs";
    private static final String KEY_THEME_HEX = "sd_theme_hex";
    private static final String KEY_THEME_DARK = "sd_theme_dark";

    private volatile String activeTopHex;
    private volatile boolean activeTopDark;
    private volatile String activeBotHex;
    private volatile boolean activeBotDark;
    private volatile boolean hasActiveOverlayBars;

    private boolean isNightMode() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    private String getSavedThemeHex() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String saved = prefs.getString(KEY_THEME_HEX, null);
        if (saved != null && saved.matches("^#[0-9a-fA-F]{6}$")) {
            return saved;
        }
        return isNightMode() ? "#0d0d0c" : "#f1ece1";
    }

    private boolean getSavedThemeDark() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (prefs.contains(KEY_THEME_DARK)) {
            return prefs.getBoolean(KEY_THEME_DARK, false);
        }
        return isNightMode();
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarsSplit(String topHex, boolean topDark, String botHex, boolean botDark) {
        activeTopHex = topHex;
        activeTopDark = topDark;
        activeBotHex = botHex;
        activeBotDark = botDark;
        runOnUiThread(() -> {
            try {
                int parsedTop = Color.parseColor(topHex);
                int parsedBot = Color.parseColor(botHex);
                Window window = getWindow();
                if (window != null) {
                    if (Build.VERSION.SDK_INT < 35) {
                        window.setStatusBarColor(parsedTop);
                        window.setNavigationBarColor(parsedBot);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        window.setNavigationBarContrastEnforced(false);
                        window.setStatusBarContrastEnforced(false);
                    }
                    View decor = window.getDecorView();
                    decor.setBackgroundColor(parsedTop);
                    WindowInsetsControllerCompat ctrl = new WindowInsetsControllerCompat(window, decor);
                    ctrl.setAppearanceLightStatusBars(!topDark);
                    ctrl.setAppearanceLightNavigationBars(!botDark);
                }
                if (this.bridge != null && this.bridge.getWebView() != null) {
                    this.bridge.getWebView().setBackgroundColor(parsedBot);
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void applySystemBars(String hexColor, boolean isDark) {
        applySystemBarsSplit(hexColor, isDark, hexColor, isDark);
    }

    private void reapplyCurrentSystemBars() {
        if (hasActiveOverlayBars && activeTopHex != null && activeBotHex != null) {
            applySystemBarsSplit(activeTopHex, activeTopDark, activeBotHex, activeBotDark);
        } else {
            applySystemBars(getSavedThemeHex(), getSavedThemeDark());
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        boolean bootDark = getSavedThemeDark();
        String bootHex = getSavedThemeHex();
        applySystemBars(bootHex, bootDark);

        if (this.bridge != null) {
            String otaPath = AppUpdaterPlugin.prepareStartupBundlePath(this);
            if (otaPath != null) {
                this.bridge.setServerBasePath(otaPath);
            }
            WebView webView = this.bridge.getWebView();
            if (webView != null) {
                webView.setBackgroundColor(Color.parseColor(bootHex));
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
                webView.setVerticalScrollBarEnabled(false);
                webView.setHorizontalScrollBarEnabled(false);
                webView.addJavascriptInterface(new DeckUpdateBridge(), "DeckUpdateBridge");
                webView.addJavascriptInterface(new DeckSecureVault(this), "DeckSecureVault");
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        reapplyCurrentSystemBars();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        Window window = getWindow();
        if (window != null && window.getDecorView() != null) {
            // Re-apply after Capacitor 8 SystemBars plugin processes configuration change.
            window.getDecorView().post(this::reapplyCurrentSystemBars);
        } else {
            reapplyCurrentSystemBars();
        }
    }

    public class DeckUpdateBridge {
        @JavascriptInterface
        public String getInstallerPackage() {
            try {
                PackageManager pm = getPackageManager();
                String pkg = getPackageName();
                String installer;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    installer = pm.getInstallSourceInfo(pkg).getInstallingPackageName();
                } else {
                    installer = pm.getInstallerPackageName(pkg);
                }
                return installer != null ? installer : "";
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null || !url.startsWith("https://")) return false;
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void setSystemBars(String hexColor, boolean isDark) {
            if (hexColor == null || !hexColor.matches("^#[0-9a-fA-F]{6}$")) return;
            hasActiveOverlayBars = false;
            try {
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                        .edit()
                        .putString(KEY_THEME_HEX, hexColor)
                        .putBoolean(KEY_THEME_DARK, isDark)
                        .apply();
            } catch (Exception ignored) {
            }
            applySystemBars(hexColor, isDark);
        }

        @JavascriptInterface
        public void setSystemBarsSplit(String topHex, boolean topDark, String botHex, boolean botDark) {
            if (topHex == null || !topHex.matches("^#[0-9a-fA-F]{6}$")) return;
            if (botHex == null || !botHex.matches("^#[0-9a-fA-F]{6}$")) return;
            hasActiveOverlayBars = true;
            applySystemBarsSplit(topHex, topDark, botHex, botDark);
        }

        @JavascriptInterface
        public void triggerHaptic(String kind) {
            runOnUiThread(() -> {
                try {
                    if (bridge == null || bridge.getWebView() == null) return;
                    int feedback = "confirm".equals(kind)
                            ? HapticFeedbackConstants.VIRTUAL_KEY
                            : HapticFeedbackConstants.CLOCK_TICK;
                    bridge.getWebView().performHapticFeedback(feedback);
                } catch (Exception ignored) {
                }
            });
        }
    }
}
