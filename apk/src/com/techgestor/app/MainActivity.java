package com.techgestor.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Casca Android do protótipo TechGestor.
 *
 * Os arquivos do protótipo (index.html, styles.css, app.js) ficam em assets/www e são
 * servidos por uma origem https virtual (techgestor.local). Assim o localStorage do
 * WebView funciona como em um site normal e os dados continuam salvos no aparelho.
 */
public class MainActivity extends Activity {

    private static final String ORIGIN = "https://techgestor.local/";
    private WebView web;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("css", "text/css");
        MIME.put("js", "application/javascript");
        MIME.put("json", "application/json");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("webp", "image/webp");
        MIME.put("ico", "image/x-icon");
        MIME.put("woff2", "font/woff2");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setStatusBar();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0B1220"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(true);

        web.addJavascriptInterface(new ShareBridge(), "AndroidShare");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                return assetResponse(path);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url.toString().startsWith(ORIGIN)) {
                    return false;
                }
                openExternally(url);
                return true;
            }
        });

        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }

    /**
     * Ponte usada pelo app (window.AndroidShare): recebe o comprovante em PDF
     * e abre o compartilhamento do Android com o arquivo anexado e o texto pronto.
     */
    private class ShareBridge {
        @JavascriptInterface
        public String sharePdf(final String base64, final String name, final String subject, final String body) {
            if (base64 == null || base64.length() == 0) return "text";
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (Exception e) {
                return "text";
            }
            final String fileName = (name == null || name.trim().length() == 0) ? "comprovante.pdf" : name.trim();
            final String mailSubject = subject == null ? "" : subject;
            final String mailBody = body == null ? "" : body;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    sharePdfFile(bytes, fileName, mailSubject, mailBody);
                }
            });
            return "ok";
        }
    }

    private void sharePdfFile(byte[] bytes, String name, String subject, String body) {
        Uri uri = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            OutputStream out = null;
            try {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/TechGestor");
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    out = getContentResolver().openOutputStream(uri);
                    out.write(bytes);
                    out.flush();
                }
            } catch (Exception e) {
                uri = null;
            } finally {
                if (out != null) {
                    try { out.close(); } catch (Exception ignored) { }
                }
            }
        }
        Intent send = new Intent(Intent.ACTION_SEND);
        if (uri != null) {
            send.setType("application/pdf");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            send.setType("text/plain");
        }
        send.putExtra(Intent.EXTRA_SUBJECT, subject);
        send.putExtra(Intent.EXTRA_TEXT, body);
        try {
            startActivity(Intent.createChooser(send, "Enviar comprovante"));
        } catch (Exception ignored) {
        }
    }

    private void setStatusBar() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            w.setStatusBarColor(Color.parseColor("#0B1220"));
            w.setNavigationBarColor(Color.parseColor("#0B1220"));
        }
    }

    private WebResourceResponse assetResponse(String path) {
        if (path == null || path.isEmpty() || path.equals("/")) {
            path = "/index.html";
        }
        String rel = path.startsWith("/") ? path.substring(1) : path;
        String ext = rel.contains(".")
                ? rel.substring(rel.lastIndexOf('.') + 1).toLowerCase()
                : "html";
        String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
        try {
            InputStream in = getAssets().open("www/" + rel);
            WebResourceResponse res = new WebResourceResponse(mime, "utf-8", in);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            res.setResponseHeaders(headers);
            return res;
        } catch (Exception e) {
            return null;
        }
    }

    private void openExternally(Uri uri) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(i);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
