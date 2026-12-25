package com.turantoprak.signaldeck;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Self-hosted, zero-dependency Hybrid OTA Updater for SignalDeck (Android):
 *  1) Web Live Update: downloads a SHA-256 verified dist.zip bundle from GitHub
 *     and switches Capacitor's live server base path with automatic crash rollback.
 *  2) In-App APK Updater: downloads a signed APK from GitHub Releases and opens
 *     Android's native package installer via FileProvider.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String PREFS_NAME = "deck_ota_updater";
    private static final String KEY_BUNDLE_PATH = "activeBundlePath";
    private static final String KEY_WEB_VERSION = "activeWebVersion";
    private static final String KEY_NATIVE_CODE = "activeForNativeCode";
    private static final String KEY_PENDING_VERIFY = "pendingVerify";
    private static final String KEY_LAST_ROLLBACK = "lastRollbackVersion";
    private static final long MAX_WEB_ZIP_BYTES = 25L * 1024L * 1024L;
    private static final long MAX_UNZIP_BYTES = 60L * 1024L * 1024L;
    private static final int MAX_UNZIP_ENTRIES = 1500;
    private static final long MAX_APK_BYTES = 140L * 1024L * 1024L;
    private static final int MAX_REDIRECTS = 5;
    private static final Pattern SHA256_RE = Pattern.compile("^[a-f0-9]{64}$");

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "raw.githubusercontent.com",
            "turantoprakbilge.github.io"
    ));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private interface ProgressListener {
        void onProgress(int percent);
    }

    private static boolean isAllowedHttpsUrl(String raw) {
        try {
            URL u = new URL(raw);
            return "https".equalsIgnoreCase(u.getProtocol())
                    && u.getHost() != null
                    && ALLOWED_HOSTS.contains(u.getHost().toLowerCase());
        } catch (Exception e) {
            return false;
        }
    }

    private static String getVersionName(Context ctx) {
        try {
            PackageInfo info = getPkgInfo(ctx);
            return info.versionName != null ? info.versionName : "1.0.0";
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    private static long getVersionCode(Context ctx) {
        try {
            PackageInfo info = getPkgInfo(ctx);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Exception e) {
            return 0L;
        }
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getPkgInfo(Context ctx) throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), PackageManager.PackageInfoFlags.of(0));
        }
        return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
    }

    public static String prepareStartupBundlePath(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String bundlePath = prefs.getString(KEY_BUNDLE_PATH, null);
        if (bundlePath == null) return null;

        String webVer = prefs.getString(KEY_WEB_VERSION, "");
        long forNative = prefs.getLong(KEY_NATIVE_CODE, -1L);
        boolean pendingVerify = prefs.getBoolean(KEY_PENDING_VERIFY, false);
        long currentNative = getVersionCode(ctx);

        // Newer APK installed -> discard older Web OTA bundle so native dist/ wins
        if (forNative != currentNative) {
            clearOtaState(ctx);
            return null;
        }

        // Previous launch crashed before notifyAppReady() -> rollback automatically
        if (pendingVerify) {
            prefs.edit()
                    .remove(KEY_BUNDLE_PATH)
                    .remove(KEY_WEB_VERSION)
                    .remove(KEY_NATIVE_CODE)
                    .putBoolean(KEY_PENDING_VERIFY, false)
                    .putString(KEY_LAST_ROLLBACK, webVer)
                    .apply();
            deleteRecursive(new File(bundlePath));
            return null;
        }

        File indexFile = new File(bundlePath, "index.html");
        if (!indexFile.exists() || indexFile.length() == 0L) {
            clearOtaState(ctx);
            return null;
        }

        prefs.edit().putBoolean(KEY_PENDING_VERIFY, true).apply();
        return bundlePath;
    }

    private static void clearOtaState(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String oldPath = prefs.getString(KEY_BUNDLE_PATH, null);
        prefs.edit()
                .remove(KEY_BUNDLE_PATH)
                .remove(KEY_WEB_VERSION)
                .remove(KEY_NATIVE_CODE)
                .putBoolean(KEY_PENDING_VERIFY, false)
                .apply();
        if (oldPath != null) deleteRecursive(new File(oldPath));
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) deleteRecursive(c);
        }
        try { f.delete(); } catch (Exception ignored) {}
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    private HttpURLConnection openSafeConnection(String rawUrl) throws Exception {
        String curUrl = rawUrl;
        int redirects = 0;
        while (true) {
            if (!isAllowedHttpsUrl(curUrl)) {
                throw new SecurityException("Disallowed update URL host: " + curUrl);
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(curUrl).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "SignalDeck-Android-Updater");
            conn.setUseCaches(false);
            int code = conn.getResponseCode();
            if (code >= 301 && code <= 308 && code != 304) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) throw new IllegalStateException("Redirect missing Location");
                if (++redirects > MAX_REDIRECTS) throw new IllegalStateException("Too many redirects");
                curUrl = new URL(new URL(curUrl), loc).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new IllegalStateException("HTTP " + code);
            }
            return conn;
        }
    }

    private String downloadWithHash(String url, File destFile, long maxBytes, ProgressListener onProgress) throws Exception {
        HttpURLConnection conn = openSafeConnection(url);
        long total = conn.getContentLengthLong();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long downloaded = 0L;
        int lastPct = -1;

        File parent = destFile.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();

        try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(destFile)) {
            byte[] buf = new byte[16 * 1024];
            int read;
            while ((read = in.read(buf)) > 0) {
                downloaded += read;
                if (downloaded > maxBytes) {
                    destFile.delete();
                    throw new IllegalStateException("Download exceeds safety cap");
                }
                digest.update(buf, 0, read);
                out.write(buf, 0, read);
                if (onProgress != null && total > 0) {
                    int pct = (int) Math.max(0, Math.min(100, (downloaded * 100L) / total));
                    if (pct != lastPct && (pct == 100 || pct - lastPct >= 4)) {
                        lastPct = pct;
                        onProgress.onProgress(pct);
                    }
                }
            }
        } finally {
            conn.disconnect();
        }
        return toHex(digest.digest());
    }

    private File safeUnzip(File zipFile, File targetDir) throws Exception {
        if (targetDir.exists()) deleteRecursive(targetDir);
        targetDir.mkdirs();
        String canonicalTarget = targetDir.getCanonicalPath() + File.separator;
        long totalUnzipped = 0L;
        int entries = 0;

        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (++entries > MAX_UNZIP_ENTRIES) {
                    throw new SecurityException("Too many archive entries");
                }
                String safeName = entry.getName().replace('\\', '/');
                File outFile = new File(targetDir, safeName);
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalTarget) && !canonicalOut.equals(targetDir.getCanonicalPath())) {
                    throw new SecurityException("Zip path traversal blocked");
                }
                if (entry.isDirectory()) {
                    outFile.mkdirs();
                } else {
                    File p = outFile.getParentFile();
                    if (p != null && !p.exists()) p.mkdirs();
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[8192];
                        int r;
                        while ((r = zis.read(buf)) > 0) {
                            totalUnzipped += r;
                            if (totalUnzipped > MAX_UNZIP_BYTES) {
                                throw new SecurityException("Extracted archive too large");
                            }
                            fos.write(buf, 0, r);
                        }
                    }
                }
                zis.closeEntry();
            }
        }

        if (new File(targetDir, "index.html").exists()) return targetDir;
        File[] children = targetDir.listFiles(File::isDirectory);
        if (children != null && children.length == 1 && new File(children[0], "index.html").exists()) {
            return children[0];
        }
        throw new IllegalStateException("OTA bundle missing index.html");
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        Context ctx = getContext();
        String verName = getVersionName(ctx);
        long verCode = getVersionCode(ctx);
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String activePath = prefs.getString(KEY_BUNDLE_PATH, null);
        String webVer = prefs.getString(KEY_WEB_VERSION, null);
        String rolledBack = prefs.getString(KEY_LAST_ROLLBACK, null);
        boolean otaActive = activePath != null && new File(activePath, "index.html").exists();

        JSObject out = new JSObject()
                .put("versionName", verName)
                .put("versionCode", verCode)
                .put("webVersion", webVer != null ? webVer : verName)
                .put("isOtaActive", otaActive);
        if (rolledBack != null) out.put("lastRollbackVersion", rolledBack);
        call.resolve(out);
    }

    @PluginMethod
    public void notifyAppReady(PluginCall call) {
        getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_PENDING_VERIFY, false).apply();
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void fetchJson(PluginCall call) {
        String url = call.getString("url", "");
        if (!isAllowedHttpsUrl(url)) {
            call.reject("Disallowed URL");
            return;
        }
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openSafeConnection(url);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line).append('\n');
                }
                call.resolve(new JSObject().put("body", sb.toString()));
            } catch (Exception e) {
                call.reject("Fetch failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void applyWebUpdate(PluginCall call) {
        String url = call.getString("url", "");
        String expectedSha = call.getString("sha256", "").trim().toLowerCase();
        String version = call.getString("version", "").trim();
        long minNative = call.getLong("minNativeVersionCode", 0L);
        boolean reloadNow = Boolean.TRUE.equals(call.getBoolean("reloadNow", true));

        if (!isAllowedHttpsUrl(url)) {
            call.reject("Invalid or disallowed bundle URL");
            return;
        }
        if (!SHA256_RE.matcher(expectedSha).matches()) {
            call.reject("Missing or invalid SHA-256 checksum");
            return;
        }
        long currentNative = getVersionCode(getContext());
        if (minNative > currentNative) {
            call.reject("NATIVE_UPDATE_REQUIRED");
            return;
        }

        String safeFolder = version.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeFolder.isEmpty()) safeFolder = "latest";
        final String finalFolder = safeFolder;

        executor.execute(() -> {
            Context ctx = getContext();
            File otaRoot = new File(ctx.getFilesDir(), "ota");
            File tmpZip = new File(otaRoot, "tmp-" + finalFolder + ".zip");
            try {
                String actualSha = downloadWithHash(url, tmpZip, MAX_WEB_ZIP_BYTES, pct ->
                        notifyListeners("otaProgress", new JSObject().put("kind", "web").put("percent", pct)));
                if (!actualSha.equals(expectedSha)) {
                    tmpZip.delete();
                    call.reject("SHA-256 mismatch");
                    return;
                }

                File bundlesDir = new File(otaRoot, "bundles");
                File extractTarget = new File(bundlesDir, finalFolder);
                File servedDir = safeUnzip(tmpZip, extractTarget);
                tmpZip.delete();

                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String prevPath = prefs.getString(KEY_BUNDLE_PATH, null);
                prefs.edit()
                        .putString(KEY_BUNDLE_PATH, servedDir.getAbsolutePath())
                        .putString(KEY_WEB_VERSION, version)
                        .putLong(KEY_NATIVE_CODE, currentNative)
                        .putBoolean(KEY_PENDING_VERIFY, true)
                        .remove(KEY_LAST_ROLLBACK)
                        .apply();

                File[] siblings = bundlesDir.listFiles();
                if (siblings != null) {
                    String keepCanon = extractTarget.getCanonicalPath();
                    for (File f : siblings) {
                        String fc = f.getCanonicalPath();
                        if (!fc.equals(keepCanon) && (prevPath == null || !prevPath.startsWith(fc))) {
                            deleteRecursive(f);
                        }
                    }
                }

                if (reloadNow && getBridge() != null && getActivity() != null) {
                    getActivity().runOnUiThread(() -> getBridge().setServerBasePath(servedDir.getAbsolutePath()));
                }
                call.resolve(new JSObject().put("ok", true).put("version", version).put("path", servedDir.getAbsolutePath()));
            } catch (Exception e) {
                tmpZip.delete();
                call.reject("Web OTA failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void resetToBundled(PluginCall call) {
        clearOtaState(getContext());
        if (getBridge() != null && getActivity() != null) {
            getActivity().runOnUiThread(() -> getBridge().setServerAssetPath("public"));
        }
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String url = call.getString("url", "");
        String expectedSha = call.getString("sha256", "").trim().toLowerCase();
        if (!isAllowedHttpsUrl(url)) {
            call.reject("Invalid or disallowed APK URL");
            return;
        }
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(permIntent);
            } catch (Exception ignored) {}
            call.resolve(new JSObject().put("status", "NEEDS_PERMISSION"));
            return;
        }

        executor.execute(() -> {
            File outApk = new File(new File(ctx.getCacheDir(), "updates"), "app-update.apk");
            try {
                String actualSha = downloadWithHash(url, outApk, MAX_APK_BYTES, pct ->
                        notifyListeners("otaProgress", new JSObject().put("kind", "apk").put("percent", pct)));
                if (!expectedSha.isEmpty() && SHA256_RE.matcher(expectedSha).matches() && !actualSha.equals(expectedSha)) {
                    outApk.delete();
                    call.reject("APK SHA-256 mismatch");
                    return;
                }
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outApk);
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(uri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);
                call.resolve(new JSObject().put("status", "INSTALLER_OPENED").put("sha256", actualSha));
            } catch (Exception e) {
                call.reject("APK update failed: " + e.getMessage());
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
