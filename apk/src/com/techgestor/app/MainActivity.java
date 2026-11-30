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

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Casca Android do TechGestor.
 *
 * Os arquivos do app ficam em assets/www e são servidos por uma origem https
 * virtual (techgestor.local). Assim o localStorage do WebView funciona como em
 * um site normal e os dados continuam salvos no aparelho.
 *
 * O app não usa rede: o manifest não pede INTERNET e as páginas são restritas
 * por Content-Security-Policy a recursos locais.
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
                return assetResponse(request.getUrl().getPath());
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
     * Ponte usada pelo app (window.AndroidShare): recebe um arquivo em base64
     * (PDF do comprovante ou JSON do backup) e abre o compartilhamento do
     * Android com o arquivo anexado e o texto pronto.
     */
    private class ShareBridge {
        @JavascriptInterface
        public String sharePdf(final String base64, final String name, final String subject, final String body) {
            return shareFile(base64, name, "application/pdf", subject, body);
        }

        @JavascriptInterface
        public String shareFile(final String base64, final String name, final String mime, final String subject, final String body) {
            if (base64 == null || base64.length() == 0) return "text";
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (Exception e) {
                return "text";
            }
            final String fileName = (name == null || name.trim().length() == 0) ? "techgestor.bin" : name.trim();
            final String type = (mime == null || mime.trim().length() == 0) ? "application/octet-stream" : mime.trim();
            final String mailSubject = subject == null ? "" : subject;
            final String mailBody = body == null ? "" : body;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    shareFileNow(bytes, fileName, type, mailSubject, mailBody);
                }
            });
            return "ok";
        }
    }

    private void shareFileNow(byte[] bytes, String name, String mime, String subject, String body) {
        Uri uri = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            OutputStream out = null;
            try {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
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
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            send.setType("text/plain");
        }
        send.putExtra(Intent.EXTRA_SUBJECT, subject);
        send.putExtra(Intent.EXTRA_TEXT, body);
        try {
            startActivity(Intent.createChooser(send, "Enviar do TechGestor"));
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
        if (rel.contains("..")) {
            return notFound();
        }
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
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        WebResourceResponse res = new WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                new HashMap<String, String>(),
                new ByteArrayInputStream("404".getBytes())
        );
        return res;
    }

    /** Só abre externamente esquemas seguros; javascript:, file: e intent: ficam de fora. */
    private void openExternally(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (!(scheme.equals("http") || scheme.equals("https") || scheme.equals("mailto")
                || scheme.equals("tel") || scheme.equals("sms") || scheme.equals("geo"))) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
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
