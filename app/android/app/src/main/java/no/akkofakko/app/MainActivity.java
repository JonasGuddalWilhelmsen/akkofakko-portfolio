package no.akkofakko.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.provider.MediaStore;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

import androidx.core.content.FileProvider;
import androidx.documentfile.provider.DocumentFile;
import androidx.webkit.WebViewAssetLoader;


/**
 * A single WebView that owns the whole app.
 *
 * The page is served from https://appassets.androidplatform.net/assets/www/ so
 * localStorage, fetch() and the OpenRouter calls all behave as they would in a
 * browser. Photos come back through the ordinary system file picker; the live
 * barcode scanner asks for camera access through the WebView permission bridge
 * below, and the camera permission is requested only when it is needed.
 */
public class MainActivity extends Activity {

    /* Gradle puts the contents of app/www at the root of the APK's assets/
       folder, so the page lives at /index.html and every relative reference
       (css/app.css, js/app.js, data/seed.json) resolves under the same root.
       tools/check_assets.py checks this mapping against the built APK. */
    private static final String START_URL =
            "https://appassets.androidplatform.net/index.html";
    private static final int FILE_PICK_REQUEST = 4711;
    private static final int CAMERA_REQUEST = 4714;
    private static final int CAMERA_PERMISSION_REQUEST = 4715;
    private static final int SCAN_REQUEST = 4716;

    /* The code shapes the camera screen looks for: the retail linear codes and
       the QR-style codes a package may carry instead. */
    private static final java.util.List<String> SCAN_FORMATS = java.util.Arrays.asList(
            "UPC_A", "UPC_E", "EAN_8", "EAN_13", "QR_CODE", "DATA_MATRIX", "AZTEC");

    private WebView web;
    private ValueCallback<Uri[]> pendingFiles;
    /* The height of the bottom system bar, in CSS pixels, which is what the page
       thinks in. WindowInsets arrive in physical pixels, so they are divided by
       the display density before they go across. */
    private int insetBottomCss = 0;
    private static final int FOLDER_PICK_REQUEST = 4712;
    private static final int NOTIFICATION_REQUEST = 4713;
    private volatile String bodyweightFolder;
    private android.net.Uri pendingCameraUri;
    private File pendingCameraFile;
    private volatile File lastCameraFile;
    private android.webkit.PermissionRequest pendingCameraPermission;
    /* true while a sheet, the keypad or the full screen chart is open, so Back
       closes that instead of the app. */
    private volatile boolean overlayOpen;

    /** Opens the system folder picker, which returns a URI we may keep writing to. */
    private void pickFolderNow() {
        try {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), FOLDER_PICK_REQUEST);
        } catch (Exception e) {
            /* nothing to do: the page reports that no folder is set */
        }
    }

    /* ---- barcode and product QR scanning --------------------------------- */

    /**
     * Opens the camera screen, which reads a code from the live preview and
     * returns its raw text here. Everything the page needs afterwards (the
     * Open Food Facts lookup, the grams, the messages) happens in the page.
     */
    private void startScanNow() {
        try {
            com.google.zxing.integration.android.IntentIntegrator integrator =
                    new com.google.zxing.integration.android.IntentIntegrator(this);
            integrator.setCaptureActivity(ScanActivity.class);
            integrator.setRequestCode(SCAN_REQUEST);
            integrator.setDesiredBarcodeFormats(SCAN_FORMATS);
            integrator.setBeepEnabled(false);
            /* An empty prompt hides the library's own English status line. */
            integrator.setPrompt("");
            /* Denied camera access comes back as a plain cancellation; the page
               explains it in its own words rather than an English dialog. */
            integrator.addExtra(
                    com.google.zxing.client.android.Intents.Scan
                            .SHOW_MISSING_CAMERA_PERMISSION_DIALOG, false);
            integrator.initiateScan();
        } catch (Throwable t) {
            /* nothing opened: the page falls back to the camera it can drive */
            dispatchScanResult("", false, true);
        }
    }

    /** Hands the raw decoded text to the page, which does the rest. */
    private void dispatchScanResult(final String text, final boolean missingPermission,
                                    final boolean failed) {
        final WebView target = web;
        if (target == null) return;
        final String payload = org.json.JSONObject.quote(
                text == null || text.isEmpty() ? "" : text);
        target.post(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                web.evaluateJavascript("window.App && App.onScanResult && App.onScanResult("
                        + payload + ", " + (missingPermission ? "true" : "false")
                        + ", " + (failed ? "true" : "false") + ");", null);
            }
        });
    }

    private TextToSpeech speech;
    private boolean speechReady;
    private String queuedSpeech;
    private float speechRate = 1.0f;

    /* The page keeps its own bottom padding, so the footer paints right down to
       the bottom edge of the screen instead of stopping above a strip of bare
       window. It is told the height of the bottom system bar to keep its labels
       clear of. Called when the insets arrive and again once the page is up. */
    private void tellPageAboutInsets() {
        final WebView view = web;
        if (view == null) return;
        view.post(new Runnable() {
            @Override
            public void run() {
                view.evaluateJavascript(
                        "(function(){document.documentElement.style.setProperty('--inset-bottom','"
                                + insetBottomCss + "px');})()", null);
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        tellPageAboutInsets();
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration config) {
        super.onConfigurationChanged(config);
        tellPageAboutInsets();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0f1312"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0f1312"));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(false);
        settings.setTextZoom(100);          // the app has its own text size control
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            settings.setSafeBrowsingEnabled(false);
        }

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        android.webkit.WebResourceError error) {
                if (request == null || !request.isForMainFrame()) {
                    return;
                }
                String code = error == null ? "unknown" : String.valueOf(error.getErrorCode());
                String description = error == null ? "" : String.valueOf(error.getDescription());
                showLoadFailure(view, code, description);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url.getHost() != null && url.getHost().endsWith("androidplatform.net")) {
                    return false;
                }
                // hand anything else (links, mail) to the browser rather than
                // loading it inside the app
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                tellPageAboutInsets();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final android.webkit.PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        String origin = request.getOrigin() == null ? ""
                                : request.getOrigin().toString();
                        boolean video = false;
                        for (String resource : request.getResources()) {
                            if (android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE
                                    .equals(resource)) {
                                video = true;
                            }
                        }
                        if (!video || !origin.startsWith("https://appassets.androidplatform.net")) {
                            request.deny();
                            return;
                        }
                        if (checkSelfPermission(android.Manifest.permission.CAMERA)
                                == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            request.grant(new String[]{
                                    android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                            return;
                        }
                        if (pendingCameraPermission != null) {
                            try { pendingCameraPermission.deny(); } catch (Exception ignored) { }
                        }
                        pendingCameraPermission = request;
                        requestPermissions(new String[]{android.Manifest.permission.CAMERA},
                                CAMERA_PERMISSION_REQUEST);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (pendingFiles != null) {
                    pendingFiles.onReceiveValue(null);
                }
                pendingFiles = callback;
                if (params.isCaptureEnabled()) {
                    /* the page asked for the camera: go straight to it, with a
                       file in our cache for it to write the photo into */
                    try {
                        File dir = new File(getCacheDir(), "camera");
                        if (!dir.exists()) dir.mkdirs();
                        File photo = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
                        android.net.Uri out = FileProvider.getUriForFile(MainActivity.this,
                                getPackageName() + ".files", photo);
                        Intent shot = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        shot.putExtra(MediaStore.EXTRA_OUTPUT, out);
                        shot.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        pendingCameraUri = out;
                        pendingCameraFile = photo;
                        startActivityForResult(shot, CAMERA_REQUEST);
                        return true;
                    } catch (Exception e) {
                        pendingCameraUri = null;
                        pendingCameraFile = null;
                    }
                }
                lastCameraFile = null;
                try {
                    Intent intent = params.createIntent();
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent, FILE_PICK_REQUEST);
                    return true;
                } catch (Exception e) {
                    pendingFiles = null;
                    return false;
                }
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        /* targetSdk 35 and up force edge-to-edge, which put the top of the page
           under the status bar and clipped the Settings button. The page is
           padded by exactly the system bars instead. */
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                    android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                    android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        final int basePad = root.getPaddingTop();
        root.setOnApplyWindowInsetsListener(new android.view.View.OnApplyWindowInsetsListener() {            @Override
            public android.view.WindowInsets onApplyWindowInsets(android.view.View v, android.view.WindowInsets insets) {
                int top, bottom, left, right;
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets bars = insets.getInsets(
                            android.view.WindowInsets.Type.systemBars() |
                            android.view.WindowInsets.Type.displayCutout());
                    top = bars.top; bottom = bars.bottom; left = bars.left; right = bars.right;
                } else {
                    top = insets.getSystemWindowInsetTop();
                    bottom = insets.getSystemWindowInsetBottom();
                    left = insets.getSystemWindowInsetLeft();
                    right = insets.getSystemWindowInsetRight();
                }
                v.setPadding(left, top + basePad, right, 0);
                /* WindowInsets are physical pixels; the page lays out in CSS
                   pixels, which are physical / density. Passing the raw value
                   through made the footer three times too tall on a 3x screen. */
                float density = getResources().getDisplayMetrics().density;
                if (density <= 0) density = 1f;
                /* clamped: a bottom bar is never taller than this, and a bad
                   value would otherwise eat the whole screen */
                insetBottomCss = Math.min(96, Math.round(bottom / density));
                tellPageAboutInsets();
                return insets;
            }
        });
        root.requestApplyInsets();

        // In a debug build the live app can be inspected from the PC with
        // chrome://inspect over adb. Release builds stay closed.
        boolean debuggable =
                (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (debuggable) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        // The page can ask for an export to be written into the app's own
        // folder, which needs no permission and shows up in a file manager,
        // and it can hand the weekly review to the phone's own voice.
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        speech = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                speechReady = status == TextToSpeech.SUCCESS && speech != null;
                if (speechReady) {
                    speech.setLanguage(Locale.getDefault());
                    speech.setSpeechRate(speechRate);
                }
                if (speechReady && queuedSpeech != null) {
                    speakNow(queuedSpeech);
                    queuedSpeech = null;
                }
            }
        });

        bodyweightFolder = getPreferences(MODE_PRIVATE).getString("bodyweightFolder", null);

        /* From Android 14 the system runs back through this callback instead of
           onBackPressed, and with targetSdk 35+ it does so whether the app asks
           or not. Both paths lead to handleBack(). */
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            try {
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                        android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                        new android.window.OnBackInvokedCallback() {
                            @Override
                            public void onBackInvoked() {
                                handleBack();
                            }
                        });
            } catch (Throwable ignored) { }
        }
        if (savedInstanceState == null) {
            web.loadUrl(START_URL);
        } else {
            web.restoreState(savedInstanceState);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != CAMERA_PERMISSION_REQUEST) return;
        android.webkit.PermissionRequest pending = pendingCameraPermission;
        pendingCameraPermission = null;
        if (pending == null) return;
        boolean granted = grantResults.length > 0
                && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (granted) {
            pending.grant(new String[]{
                    android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            pending.deny();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == CAMERA_REQUEST) {
            android.net.Uri[] shot = pendingCameraUri == null ? null
                    : new android.net.Uri[]{pendingCameraUri};
            File photo = pendingCameraFile;
            pendingCameraUri = null;
            pendingCameraFile = null;
            /* remember the file only for a completed shot, so the barcode
               bridge never reads a stale photo after a cancel */
            lastCameraFile = resultCode == RESULT_OK ? photo : null;
            if (pendingFiles != null) {
                /* a cancelled shot comes back as null, which tells the page
                   that nothing was chosen */
                pendingFiles.onReceiveValue(resultCode == RESULT_OK ? shot : null);
                pendingFiles = null;
            }
            return;
        }
        if (requestCode == FOLDER_PICK_REQUEST) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                bodyweightFolder = data.getData().toString();
                try {
                    getContentResolver().takePersistableUriPermission(data.getData(),
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } catch (Exception ignored) { }
            }
            return;
        }
        if (requestCode == FILE_PICK_REQUEST) {
            lastCameraFile = null;
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    result = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        result[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            if (pendingFiles != null) {
                pendingFiles.onReceiveValue(result);
                pendingFiles = null;
            }
            return;
        }
        if (requestCode == SCAN_REQUEST) {
            boolean missingPermission = data != null && data.getBooleanExtra(
                    com.google.zxing.client.android.Intents.Scan.MISSING_CAMERA_PERMISSION, false);
            String text = null;
            if (resultCode == RESULT_OK && data != null) {
                text = data.getStringExtra(com.google.zxing.client.android.Intents.Scan.RESULT);
            }
            dispatchScanResult(text, missingPermission, false);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (bodyweightFolder != null) {
            getPreferences(MODE_PRIVATE).edit().putString("bodyweightFolder", bodyweightFolder).apply();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) {
            web.saveState(outState);
        }
    }

    /** One place that decides what Back means, whatever routed it here. */
    private void handleBack() {
        if (web == null) {
            finish();
            return;
        }
        if (overlayOpen) {
            /* ask the page to close whatever is on top: a sheet, the keypad or
               the full screen chart */
            web.evaluateJavascript("window.App && App.back && App.back();", null);
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        finish();
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    /** Called by the page whenever an overlay opens or closes. */
    private void setOverlayOpen(boolean open) {
        overlayOpen = open;
    }

    /** Shown if the bundled page cannot be loaded at all, in the app's own style. */
    private void showLoadFailure(WebView view, String code, String description) {
        String html = "<!doctype html><html lang=en><head><meta charset=utf-8>"
                + "<meta name=viewport content='width=device-width,initial-scale=1'>"
                + "<style>body{margin:0;background:#0f1312;color:#e8edeb;"
                + "font:600 17px/1.5 sans-serif;padding:1.2rem}"
                + "h1{font-size:1.4rem;color:#f2f5f4;margin:0 0 .6rem}"
                + "p{margin:0 0 .8rem}"
                + "code{background:#1a201e;border:2px solid #6d7c77;border-radius:6px;"
                + "padding:.1rem .4rem;font-size:1rem}"
                + "a{color:#9ad7cb}</style></head><body>"
                + "<h1>Akko Fakko could not open its own files</h1>"
                + "<p>The interface is stored inside the app, so this is not a network problem"
                + " and the log on the device is safe.</p>"
                + "<p>Reported reason: <code>" + code + "</code> "
                + description.replace("<", "&lt;") + "</p>"
                + "<p><a href='" + START_URL + "'>Try loading it again</a></p>"
                + "</body></html>";
        view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    private void speakNow(String text) {
        if (speechReady && speech != null) {
            speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "akkofakko");
        }
    }

    @Override
    protected void onDestroy() {
        if (speech != null) {
            speech.stop();
            speech.shutdown();
            speech = null;
            speechReady = false;
        }
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** The only thing the page can ask the shell to do. */
    private class Bridge {
        @android.webkit.JavascriptInterface
        public String platform() {
            return "android";
        }

        /* ---- barcode in the photo the camera just took -------------------- */

        @android.webkit.JavascriptInterface
        public String decodeBarcode() {
            File photo = lastCameraFile;
            lastCameraFile = null;
            if (photo == null) return "";
            try {
                return BarcodeReader.decodeFile(photo);
            } catch (Throwable t) {
                return "";
            }
        }

        /* One JPEG frame from the live camera preview, as a data URL. */
        @android.webkit.JavascriptInterface
        public String decodeImageBase64(String dataUrl) {
            if (dataUrl == null) return "";
            try {
                String encoded = dataUrl;
                int comma = dataUrl.indexOf(',');
                if (dataUrl.startsWith("data:") && comma >= 0) {
                    encoded = dataUrl.substring(comma + 1);
                }
                byte[] bytes = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
                return BarcodeReader.decodeBytes(bytes);
            } catch (Throwable t) {
                return "";
            }
        }

        /* Opens the camera screen that reads a code by itself. Its result comes
           back to the page through App.onScanResult(). */
        @android.webkit.JavascriptInterface
        public String startScan() {
            try {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        startScanNow();
                    }
                });
                return "ok";
            } catch (Throwable t) {
                return "error: " + t.getClass().getSimpleName();
            }
        }

        /* ---- the bodyweight file for the training app -------------------- */

        @android.webkit.JavascriptInterface
        public String bodyweightPickFolder() {
            try {
                runOnUiThread(MainActivity.this::pickFolderNow);
                return "ok";
            } catch (Throwable t) {
                return "error: " + t.getClass().getSimpleName();
            }
        }

        @android.webkit.JavascriptInterface
        public String bodyweightFolder() {
            String now = bodyweightFolder;
            if (now == null || now.isEmpty()) return "";
            try {
                DocumentFile dir = DocumentFile.fromTreeUri(MainActivity.this, android.net.Uri.parse(now));
                return dir == null || dir.getName() == null ? now : dir.getName();
            } catch (Throwable t) {
                return now;
            }
        }

        @android.webkit.JavascriptInterface
        public String bodyweightFolderUri() {
            return bodyweightFolder == null ? "" : bodyweightFolder;
        }

        @android.webkit.JavascriptInterface
        public void bodyweightRestoreFolder(String uri) {
            if (uri != null && !uri.isEmpty()) bodyweightFolder = uri;
        }

        /** Writes the file into the chosen folder. Returns where it went, or "". */
        @android.webkit.JavascriptInterface
        public String bodyweightWrite(String name, String content) {
            String uri = bodyweightFolder;
            if (uri == null || uri.isEmpty()) return "";
            try {
                DocumentFile dir = DocumentFile.fromTreeUri(MainActivity.this, android.net.Uri.parse(uri));
                if (dir == null || !dir.canWrite()) return "";
                DocumentFile file = dir.findFile(name);
                if (file == null) file = dir.createFile("text/markdown", name);
                if (file == null) return "";
                OutputStream out = getContentResolver().openOutputStream(file.getUri(), "wt");
                if (out == null) return "";
                try {
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                } finally {
                    out.close();
                }
                return (dir.getName() == null ? "folder" : dir.getName()) + "/" + name;
            } catch (Throwable t) {
                return "";
            }
        }

        /* ---- the read-only feed for the user's own tools ----------------- */

        @android.webkit.JavascriptInterface
        public String feedStart(int port, String token, boolean allowLan) {
            try {
                if (allowLan && android.os.Build.VERSION.SDK_INT >= 33) {
                    try {
                        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},
                                NOTIFICATION_REQUEST);
                    } catch (Throwable ignored) {
                    }
                }
                FeedService.start(MainActivity.this, port, token, allowLan);
                return "ok";
            } catch (Throwable t) {
                return "error: " + t.getClass().getSimpleName();
            }
        }

        @android.webkit.JavascriptInterface
        public String feedStop() {
            try {
                FeedService.stop(MainActivity.this);
                return "ok";
            } catch (Throwable t) {
                return "error: " + t.getClass().getSimpleName();
            }
        }

        @android.webkit.JavascriptInterface
        public String feedStatus() {
            FeedServer server = FeedService.server();
            boolean running = server != null && server.isRunning();
            return "{\"running\":" + running + ",\"port\":" + (running ? server.getPort() : 0) + "}";
        }

        @android.webkit.JavascriptInterface
        public void feedPublish(String name, String json) {
            FeedServer server = FeedService.server();
            if (server != null) server.publish(name, json);
        }

        @android.webkit.JavascriptInterface
        public String feedLocalAddress() {
            try {
                java.util.Enumeration<java.net.NetworkInterface> ifaces =
                        java.net.NetworkInterface.getNetworkInterfaces();
                while (ifaces.hasMoreElements()) {
                    java.net.NetworkInterface iface = ifaces.nextElement();
                    if (!iface.isUp() || iface.isLoopback()) continue;
                    java.util.Enumeration<java.net.InetAddress> addrs = iface.getInetAddresses();
                    while (addrs.hasMoreElements()) {
                        java.net.InetAddress addr = addrs.nextElement();
                        if (addr instanceof java.net.Inet4Address && !addr.isLoopbackAddress()) {
                            return addr.getHostAddress();
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            return "127.0.0.1";
        }

        @android.webkit.JavascriptInterface
        public void setOverlayOpen(boolean open) {
            MainActivity.this.setOverlayOpen(open);
        }

        @android.webkit.JavascriptInterface
        public String canSpeak() {
            return "ok";
        }

        @android.webkit.JavascriptInterface
        public void setSpeechRate(float rate) {
            speechRate = Math.max(0.5f, Math.min(2.0f, rate));
            if (speechReady && speech != null) {
                speech.setSpeechRate(speechRate);
            }
        }

        @android.webkit.JavascriptInterface
        public String speak(String text) {
            if (text == null || text.trim().isEmpty()) {
                return "";
            }
            if (!speechReady) {
                queuedSpeech = text;
                return "ok";
            }
            speakNow(text);
            return "ok";
        }

        @android.webkit.JavascriptInterface
        public void stopSpeak() {
            queuedSpeech = null;
            if (speech != null) {
                speech.stop();
            }
        }

        @android.webkit.JavascriptInterface
        public String saveFile(String name, String content) {
            try {
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (safe.isEmpty()) {
                    safe = "akkofakko-export.json";
                }
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
                if (dir == null) {
                    dir = getFilesDir();
                }
                if (!dir.exists() && !dir.mkdirs()) {
                    return "";
                }
                File out = new File(dir, safe);
                java.io.FileOutputStream stream = new java.io.FileOutputStream(out);
                try {
                    stream.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    stream.flush();
                } finally {
                    stream.close();
                }
                return out.getAbsolutePath();
            } catch (Exception e) {
                return "";
            }
        }
    }
}
