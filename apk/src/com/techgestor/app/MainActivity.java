package com.techgestor.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.DialogInterface;
import android.content.Intent;
import android.app.KeyguardManager;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Base64;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.KeyStore;
import java.util.concurrent.Executor;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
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
    private static final int OPEN_BACKUP = 1;
    private static final int ASK_STORAGE = 2;
    private WebView web;
    private int screenRequest;
    private boolean checkingBack;
    private ValueCallback<Uri[]> backupSelection;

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
        // Começa protegido até a primeira tela pública terminar de desenhar.
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);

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

        web.addJavascriptInterface(new PrivacyBridge(), "AndroidPrivacy");
        web.addJavascriptInterface(new ShareBridge(), "AndroidShare");
        web.addJavascriptInterface(new BackupBridge(), "AndroidBackup");
        web.addJavascriptInterface(new ClockBridge(), "AndroidClock");
        web.addJavascriptInterface(new ClipboardBridge(), "AndroidClipboard");
        web.addJavascriptInterface(new BiometricsBridge(), "AndroidBiometrics");

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                DialogInterface.OnClickListener respond = new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int button) {
                        if (button == DialogInterface.BUTTON_POSITIVE) result.confirm();
                        else result.cancel();
                    }
                };
                AlertDialog dialog = new AlertDialog.Builder(MainActivity.this)
                        .setTitle("TechGestor")
                        .setMessage(message)
                        .setPositiveButton("Confirmar", respond)
                        .setNegativeButton("Cancelar", respond)
                        .setOnCancelListener(new DialogInterface.OnCancelListener() {
                            @Override
                            public void onCancel(DialogInterface dialog) {
                                result.cancel();
                            }
                        })
                        .create();
                dialog.show();
                /* Só depois de show() a janela do diálogo existe. Consultá-la antes
                   derrubava o confirm() nas telas protegidas (Ajustes e cofre). */
                if ((getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE) != 0) {
                    Window dialogWindow = dialog.getWindow();
                    if (dialogWindow != null) {
                        dialogWindow.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    }
                }
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (backupSelection != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                backupSelection = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                /* O accept do <input> escolhe o seletor: as fotos do chamado e o
                   anexo de imagem pedem imagem; o backup pede arquivo de dados. */
                if (isImageRequest(params)) {
                    picker.setType("image/*");
                } else {
                    picker.setType("*/*");
                    picker.putExtra(Intent.EXTRA_MIME_TYPES,
                            new String[]{"application/json", "text/plain", "application/octet-stream"});
                }
                try {
                    startActivityForResult(picker, OPEN_BACKUP);
                } catch (ActivityNotFoundException e) {
                    finishBackupSelection(null);
                    Toast.makeText(MainActivity.this,
                            "Não foi possível abrir o seletor de arquivos.",
                            Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });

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

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != OPEN_BACKUP) return;
        Uri file = resultCode == RESULT_OK && data != null ? data.getData() : null;
        if (file != null && !ContentResolver.SCHEME_CONTENT.equals(file.getScheme())) file = null;
        finishBackupSelection(file);
    }

    /* "image/*" chega no acceptTypes quando o <input type="file"> pede imagem. */
    private static boolean isImageRequest(WebChromeClient.FileChooserParams params) {
        String[] types = params == null ? null : params.getAcceptTypes();
        if (types == null) return false;
        for (String type : types) {
            if (type != null && type.toLowerCase().indexOf("image") >= 0) return true;
        }
        return false;
    }

    private void finishBackupSelection(Uri file) {
        ValueCallback<Uri[]> callback = backupSelection;
        backupSelection = null;
        if (callback != null) callback.onReceiveValue(file == null ? null : new Uri[]{file});
    }

    private class PrivacyBridge {
        @JavascriptInterface
        public void setProtected(final boolean protect, final int request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web == null) return;
                    screenRequest = request;
                    if (protect) {
                        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        web.evaluateJavascript("window.techGestorScreenProtected(" + request + ")", null);
                        return;
                    }
                    // Aguarda a troca de conteúdo antes de liberar a captura.
                    web.postVisualStateCallback(request, new WebView.VisualStateCallback() {
                        @Override
                        public void onComplete(long ignored) {
                            if (web == null) return;
                            final WebView visible = web;
                            visible.getViewTreeObserver().addOnDrawListener(new android.view.ViewTreeObserver.OnDrawListener() {
                                private boolean drawn;
                                @Override
                                public void onDraw() {
                                    if (drawn) return;
                                    drawn = true;
                                    final android.view.ViewTreeObserver.OnDrawListener listener = this;
                                    visible.post(new Runnable() {
                                        @Override
                                        public void run() {
                                            if (visible.getViewTreeObserver().isAlive()) {
                                                visible.getViewTreeObserver().removeOnDrawListener(listener);
                                            }
                                            if (web == visible && screenRequest == request) {
                                                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                                            }
                                        }
                                    });
                                }
                            });
                            visible.invalidate();
                        }
                    });
                }
            });
        }
    }

    /**
     * Ponte usada pelo app (window.AndroidShare): recebe um arquivo em base64
     * (PDF do comprovante ou JSON do backup) e abre o compartilhamento do
     * Android com o arquivo anexado e o texto pronto.
     *
     * Devolve "ok" só quando existe arquivo de verdade para anexar; "text"
     * quando o app precisa avisar que só o texto vai seguir.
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
            final Uri uri = storeFile(bytes, fileName, type);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    shareFileNow(uri, fileName, type, mailSubject, mailBody);
                }
            });
            return uri != null ? "ok" : "text";
        }
    }

    /** Relógio monotônico do Android: imune a ajustes de hora do aparelho. */
    private class ClockBridge {
        @JavascriptInterface
        public long elapsedRealtime() {
            return SystemClock.elapsedRealtime();
        }
    }

    /** Copia a senha marcando o conteúdo como sensível e limpa depois. */
    private class ClipboardBridge {
        @JavascriptInterface
        public String copySensitive(final String text, final int seconds) {
            try {
                final ClipboardManager manager = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (manager == null) return "erro";
                ClipData clip = ClipData.newPlainText("TechGestor", text);
                /* Android 13+: o sistema oculta a prévia do conteúdo copiado. */
                if (Build.VERSION.SDK_INT >= 33) {
                    PersistableBundle extras = new PersistableBundle();
                    extras.putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true);
                    clip.getDescription().setExtras(extras);
                }
                manager.setPrimaryClip(clip);
                final int delay = Math.max(5, seconds) * 1000;
                new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            if (!manager.hasPrimaryClip() || manager.getPrimaryClip() == null) return;
                            CharSequence current = manager.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this);
                            if (text.contentEquals(current)) {
                                if (Build.VERSION.SDK_INT >= 28) manager.clearPrimaryClip();
                                else manager.setPrimaryClip(ClipData.newPlainText("", ""));
                            }
                        } catch (Exception ignored) {
                        }
                    }
                }, delay);
                return "ok";
            } catch (Exception e) {
                return "erro";
            }
        }
    }

    /**
     * Grava o arquivo e devolve o URI para o Intent. No Android 10+ usa
     * Downloads (o arquivo fica visível para o usuário); antes disso, ou se
     * o MediaStore falhar, grava no cache e serve pelo ShareProvider.
     */
    /**
     * Ponte do backup automático (window.AndroidBackup): grava, lista, lê e
     * apaga as cópias guardadas na memória do aparelho. O app decide quando
     * copiar; aqui só cuidamos dos arquivos.
     *
     * Tudo devolve uma string JSON: {"ok":true,...} ou {"ok":false,"error":"..."}.
     */
    /**
     * Biometria do cofre (Android 9+).
     *
     * A chave AES do cofre é guardada cifrada por uma chave do Android
     * Keystore (não exportável). O acesso passa pelo BiometricPrompt desta
     * ponte; se o aparelho não tiver biometria, o PIN continua sendo o único
     * caminho. Sem dependências externas (nada de AndroidX).
     */
    private class BiometricsBridge {
        private static final String ALIAS = "techgestor.vault.bio";
        private final Executor mainExecutor = new Executor() {
            @Override
            public void execute(Runnable command) {
                runOnUiThread(command);
            }
        };

        @JavascriptInterface
        public boolean available() {
            if (Build.VERSION.SDK_INT < 28) return false;
            try {
                PackageManager pm = getPackageManager();
                boolean hardware = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                        || pm.hasSystemFeature(PackageManager.FEATURE_FACE)
                        || pm.hasSystemFeature(PackageManager.FEATURE_IRIS);
                KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                return hardware && km != null && km.isDeviceSecure();
            } catch (Exception e) {
                return false;
            }
        }

        /** Cifra a chave bruta do cofre (base64) e devolve {ok,iv,ct}. */
        @JavascriptInterface
        public String seal(final String keyBase64) {
            JSONObject res = new JSONObject();
            try {
                if (Build.VERSION.SDK_INT < 28) throw new Exception("android antigo");
                byte[] plain = Base64.decode(keyBase64, Base64.NO_WRAP);
                SecretKey key = ensureKey();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                byte[] ct = cipher.doFinal(plain);
                res.put("ok", true);
                res.put("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP));
                res.put("ct", Base64.encodeToString(ct, Base64.NO_WRAP));
            } catch (Exception e) {
                try {
                    res.put("ok", false);
                    res.put("error", "Não foi possível guardar a chave no aparelho.");
                } catch (Exception ignored) {
                }
            }
            return res.toString();
        }

        /** Pede a biometria e devolve a chave do cofre por techGestorBioResult. */
        @JavascriptInterface
        public String open(final String payloadJson) {
            if (Build.VERSION.SDK_INT < 28) return "erro";
            final JSONObject payload;
            try {
                payload = new JSONObject(payloadJson);
            } catch (Exception e) {
                return "erro";
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        final String iv = payload.getString("iv");
                        final String ct = payload.getString("ct");
                        BiometricPrompt.Builder builder = new BiometricPrompt.Builder(MainActivity.this)
                                .setTitle("Cofre do TechGestor")
                                .setSubtitle("Confirme para abrir as senhas")
                                .setNegativeButton("Usar PIN", mainExecutor, new DialogInterface.OnClickListener() {
                                    @Override
                                    public void onClick(DialogInterface dialog, int which) {
                                        finishBio("{\"ok\":false,\"error\":\"Biometria cancelada. Use o PIN.\"}");
                                    }
                                });
                        BiometricPrompt prompt = builder.build();
                        prompt.authenticate(new CancellationSignal(), mainExecutor,
                                new BiometricPrompt.AuthenticationCallback() {
                                    @Override
                                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                        try {
                                            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                                            cipher.init(Cipher.DECRYPT_MODE, loadKey(),
                                                    new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
                                            byte[] plain = cipher.doFinal(Base64.decode(ct, Base64.NO_WRAP));
                                            JSONObject out = new JSONObject();
                                            out.put("ok", true);
                                            out.put("key", Base64.encodeToString(plain, Base64.NO_WRAP));
                                            finishBio(out.toString());
                                        } catch (Exception e) {
                                            finishBio("{\"ok\":false,\"error\":\"Não foi possível abrir o cofre. Use o PIN.\"}");
                                        }
                                    }

                                    @Override
                                    public void onAuthenticationError(int code, CharSequence message) {
                                        finishBio("{\"ok\":false,\"error\":\"Biometria não confirmada. Use o PIN.\"}");
                                    }

                                    @Override
                                    public void onAuthenticationFailed() {
                                        // O prompt continua aberto para tentar de novo.
                                    }
                                });
                    } catch (Exception e) {
                        finishBio("{\"ok\":false,\"error\":\"Biometria indisponível neste aparelho.\"}");
                    }
                }
            });
            return "ok";
        }

        @JavascriptInterface
        public String remove() {
            try {
                KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
                ks.load(null);
                if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
                return "ok";
            } catch (Exception e) {
                return "erro";
            }
        }

        private SecretKey ensureKey() throws Exception {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build();
            kg.init(spec);
            return kg.generateKey();
        }

        private SecretKey loadKey() throws Exception {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (!ks.containsAlias(ALIAS)) throw new Exception("sem chave");
            return (SecretKey) ks.getKey(ALIAS, null);
        }

        private void finishBio(String json) {
            final WebView target = web;
            if (target == null) return;
            target.post(new Runnable() {
                @Override
                public void run() {
                    target.evaluateJavascript(
                            "window.techGestorBioResult && window.techGestorBioResult(" + JSONObject.quote(json) + ")",
                            null);
                }
            });
        }
    }
    private class BackupBridge {
        private final BackupStore store = new BackupStore(MainActivity.this);

        @JavascriptInterface
        public String save(String name, String json) {
            JSONObject res = new JSONObject();
            try {
                if (json == null || json.trim().length() < 2) throw new IOException("vazio");
                String safe = safeBackupName(name);
                if (!store.write(safe, json)) throw new IOException("gravar");
                res.put("ok", true);
                res.put("name", safe);
                res.put("dir", store.folderLabel());
                res.put("files", store.list().length());
                res.put("deleted", store.prune());
                res.put("durable", store.survives());
            } catch (Exception e) {
                putError(res, e.getMessage());
            }
            return res.toString();
        }

        @JavascriptInterface
        public String list() {
            JSONObject res = new JSONObject();
            try {
                res.put("ok", true);
                res.put("dir", store.folderLabel());
                res.put("durable", store.survives());
                res.put("files", store.list());
            } catch (Exception e) {
                putError(res, e.getMessage());
            }
            return res.toString();
        }

        @JavascriptInterface
        public String read(String name) {
            JSONObject res = new JSONObject();
            try {
                String json = store.read(safeBackupName(name));
                if (json == null) throw new IOException("nao encontrado");
                res.put("ok", true);
                res.put("json", json);
            } catch (Exception e) {
                putError(res, e.getMessage());
            }
            return res.toString();
        }

        @JavascriptInterface
        public String remove(String name) {
            JSONObject res = new JSONObject();
            try {
                if (!store.remove(safeBackupName(name))) throw new IOException("nao encontrado");
                res.put("ok", true);
            } catch (Exception e) {
                putError(res, e.getMessage());
            }
            return res.toString();
        }

        /** "ok" quando a cópia já vai para fora do app; "ask" quando falta a permissão. */
        @JavascriptInterface
        public String storageState() {
            return storageGranted() ? "ok" : "ask";
        }

        /**
         * Android 7–9: pede a permissão de armazenamento para gravar em Download.
         * No Android 10+ o MediaStore não pede permissão e a resposta sai na hora.
         */
        @JavascriptInterface
        public void askStorage() {
            if (storageGranted()) {
                notifyStorage(true);
                return;
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        requestPermissions(new String[]{
                                Manifest.permission.WRITE_EXTERNAL_STORAGE,
                                Manifest.permission.READ_EXTERNAL_STORAGE}, ASK_STORAGE);
                    } catch (Exception e) {
                        notifyStorage(false);
                    }
                }
            });
        }

        private boolean storageGranted() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return true;
            try {
                return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        == PackageManager.PERMISSION_GRANTED;
            } catch (Exception e) {
                return false;
            }
        }

        private void putError(JSONObject res, String message) {
            try {
                res.put("ok", false);
                res.put("error", message == null ? "erro" : message);
            } catch (Exception ignored) {
            }
        }
    }

    /**
     * O nome vem do JavaScript; só aceita letras, números, ponto, hífen e
     * sublinhado, sempre com o prefixo das cópias automáticas e .json no fim.
     * Sem isso, um nome com "../" escaparia da pasta de backups.
     */
    private String safeBackupName(String name) {
        StringBuilder sb = new StringBuilder();
        String raw = name == null ? "" : name;
        for (int i = 0; i < raw.length() && sb.length() < 90; i++) {
            char c = raw.charAt(i);
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
                    || c == '.' || c == '-' || c == '_') {
                sb.append(c);
            }
        }
        String safe = sb.toString();
        if (!safe.startsWith(BackupStore.PREFIX)) {
            safe = BackupStore.PREFIX + (safe.isEmpty() ? "copia" : safe);
        }
        if (!safe.endsWith(".json")) safe = safe + ".json";
        return safe;
    }

    private Uri storeFile(byte[] bytes, String name, String mime) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            OutputStream out = null;
            try {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/TechGestor");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    out = getContentResolver().openOutputStream(uri);
                    if (out == null) return cacheUri(bytes, name);
                    out.write(bytes);
                    out.flush();
                    return uri;
                }
            } catch (Exception e) {
                // cai para o cache/provider
            } finally {
                if (out != null) {
                    try { out.close(); } catch (Exception ignored) { }
                }
            }
        }
        return cacheUri(bytes, name);
    }

    private Uri cacheUri(byte[] bytes, String name) {
        try {
            File dir = new File(getCacheDir(), "share");
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            File file = new File(dir, name);
            FileOutputStream out = new FileOutputStream(file);
            try {
                out.write(bytes);
                out.flush();
            } finally {
                out.close();
            }
            return Uri.parse("content://" + ShareProvider.AUTHORITY + "/" + Uri.encode(name));
        } catch (Exception e) {
            return null;
        }
    }

    private void shareFileNow(Uri uri, String name, String mime, String subject, String body) {
        Intent send = new Intent(Intent.ACTION_SEND);
        if (uri != null) {
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            /* ClipData garante a permissão de leitura para o app escolhido. */
            send.setClipData(ClipData.newUri(getContentResolver(), name, uri));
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

    /** Resposta da permissão de armazenamento pedida pela ponte do backup. */
    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != ASK_STORAGE) return;
        boolean granted = results != null && results.length > 0
                && results[0] == PackageManager.PERMISSION_GRANTED;
        notifyStorage(granted);
    }

    /** Avisa o JavaScript para regravar a cópia depois da permissão. */
    private void notifyStorage(final boolean granted) {
        final WebView target = web;
        if (target == null) return;
        target.post(new Runnable() {
            @Override
            public void run() {
                target.evaluateJavascript(
                        "window.techGestorStorageResult && window.techGestorStorageResult(" + granted + ")",
                        null);
            }
        });
    }

    /** Voltar do Android: volta uma tela dentro do app antes de fechar. */
    @Override
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        if (checkingBack) {
            finish();
            return;
        }
        checkingBack = true;
        web.evaluateJavascript(
                "(function(){try{return !!(window.techgestorBack&&window.techgestorBack());}catch(e){return false;}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        checkingBack = false;
                        if (!"true".equals(value)) finish();
                    }
                });
    }

    @Override
    protected void onDestroy() {
        finishBackupSelection(null);
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
