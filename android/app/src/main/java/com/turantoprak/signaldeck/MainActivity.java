package com.turantoprak.signaldeck;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        if (this.bridge != null) {
            String otaPath = AppUpdaterPlugin.prepareStartupBundlePath(this);
            if (otaPath != null) {
                this.bridge.setServerBasePath(otaPath);
            }
            if (this.bridge.getWebView() != null) {
                this.bridge.getWebView().addJavascriptInterface(new DeckUpdateBridge(), "DeckUpdateBridge");
                this.bridge.getWebView().addJavascriptInterface(new DeckSecureVault(this), "DeckSecureVault");
            }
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
    }
}
