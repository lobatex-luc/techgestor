package com.techgestor.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Backups automáticos na memória do aparelho.
 *
 * Android 10+ grava em Download/TechGestor/backups pelo MediaStore, então o
 * arquivo aparece no gerenciador de arquivos e fica no aparelho mesmo depois de
 * desinstalar o app. Android 7–9 não tem MediaStore.Downloads: usa a mesma
 * pasta pública Download por arquivo (precisa da permissão de armazenamento) e,
 * sem a permissão, cai na pasta de documentos do próprio app — que a
 * desinstalação apaga.
 *
 * Só mexe nos arquivos com o prefixo "techgestor-auto-" e mantém os KEEP mais
 * recentes, apagando os antigos a cada gravação.
 */
final class BackupStore {

    static final int KEEP = 5;
    static final String PREFIX = "techgestor-auto-";

    private static final String SUBDIR = "TechGestor/backups";
    private static final String MIME = "application/json";

    private final Context ctx;

    BackupStore(Context ctx) {
        this.ctx = ctx;
    }

    private boolean modern() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    /** Caminho mostrado ao usuário. */
    String folderLabel() {
        if (modern() || publicDir() != null) {
            return Environment.DIRECTORY_DOWNLOADS + "/" + SUBDIR;
        }
        File dir = legacyDir();
        return dir == null ? "" : dir.getAbsolutePath();
    }

    /**
     * true quando a cópia fica fora da área privada do app, ou seja, continua no
     * celular depois de desinstalar o TechGestor.
     */
    boolean survives() {
        return modern() || publicDir() != null;
    }

    /** Lista as cópias, da mais recente para a mais antiga. */
    JSONArray list() {
        JSONArray out = new JSONArray();
        List<Item> items = all();
        Collections.sort(items, new Comparator<Item>() {
            @Override
            public int compare(Item a, Item b) {
                return b.name.compareTo(a.name);
            }
        });
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            JSONObject o = new JSONObject();
            try {
                o.put("name", it.name);
                o.put("savedAt", it.savedAt);
                o.put("size", it.size);
            } catch (Exception ignored) {
            }
            out.put(o);
        }
        return out;
    }

    boolean write(String name, String json) {
        if (name == null || !name.startsWith(PREFIX)) return false;
        return modern() ? writeMedia(name, json) : writeFile(name, json);
    }

    String read(String name) {
        if (name == null || !name.startsWith(PREFIX)) return null;
        return modern() ? readMedia(name) : readFile(name);
    }

    boolean remove(String name) {
        if (name == null || !name.startsWith(PREFIX)) return false;
        List<Item> items = all();
        boolean any = false;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            if (!it.name.equals(name)) continue;
            try {
                if (modern()) {
                    ctx.getContentResolver().delete(it.uri, null, null);
                } else if (it.file != null) {
                    it.file.delete();
                }
                any = true;
            } catch (Exception ignored) {
            }
        }
        return any;
    }

    /** Apaga as cópias além das KEEP mais recentes e devolve quantas saíram. */
    int prune() {
        List<Item> items = all();
        Collections.sort(items, new Comparator<Item>() {
            @Override
            public int compare(Item a, Item b) {
                return b.name.compareTo(a.name);
            }
        });
        int removed = 0;
        for (int i = KEEP; i < items.size(); i++) {
            if (remove(items.get(i).name)) removed++;
        }
        return removed;
    }

    /* ---------------------- Android 10+ (MediaStore) ---------------------- */

    private List<Item> all() {
        return modern() ? listMedia() : listFiles();
    }

    private List<Item> listMedia() {
        List<Item> out = new ArrayList<>();
        Cursor c = null;
        try {
            c = ctx.getContentResolver().query(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                    new String[]{
                            MediaStore.MediaColumns._ID,
                            MediaStore.MediaColumns.DISPLAY_NAME,
                            MediaStore.MediaColumns.DATE_MODIFIED,
                            MediaStore.MediaColumns.SIZE
                    },
                    MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?",
                    new String[]{PREFIX + "%"},
                    null);
            while (c != null && c.moveToNext()) {
                String name = c.getString(1);
                if (name == null || !name.startsWith(PREFIX)) continue;
                Item it = new Item();
                it.name = name;
                it.savedAt = c.getLong(2) * 1000L;
                it.size = c.getLong(3);
                it.uri = ContentUris.withAppendedId(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI, c.getLong(0));
                out.add(it);
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return out;
    }

    private boolean writeMedia(String name, String json) {
        remove(name);
        ContentResolver r = ctx.getContentResolver();
        ContentValues cv = new ContentValues();
        cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        cv.put(MediaStore.MediaColumns.MIME_TYPE, MIME);
        cv.put(MediaStore.MediaColumns.RELATIVE_PATH,
                Environment.DIRECTORY_DOWNLOADS + "/" + SUBDIR);
        cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = null;
        boolean ok = false;
        OutputStream out = null;
        try {
            uri = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri != null) {
                out = r.openOutputStream(uri);
                if (out != null) {
                    out.write(json.getBytes("UTF-8"));
                    out.flush();
                    ok = true;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (out != null) {
                try {
                    out.close();
                } catch (Exception ignored) {
                }
            }
        }
        if (!ok) {
            if (uri != null) {
                try {
                    r.delete(uri, null, null);
                } catch (Exception ignored) {
                }
            }
            return false;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        try {
            r.update(uri, done, null, null);
        } catch (Exception ignored) {
        }
        return true;
    }

    private String readMedia(String name) {
        List<Item> items = listMedia();
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            if (!it.name.equals(name) || it.uri == null) continue;
            InputStream in = null;
            try {
                in = ctx.getContentResolver().openInputStream(it.uri);
                if (in == null) return null;
                return streamToString(in);
            } catch (Exception ignored) {
                return null;
            } finally {
                if (in != null) {
                    try {
                        in.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return null;
    }

    /* ---------------------- Android 7–9 (arquivos) ---------------------- */

    /** Pasta Download pública do Android 7–9 (exige permissão de armazenamento). */
    private File publicDir() {
        if (modern()) return null;
        try {
            File base = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            File dir = new File(base, SUBDIR);
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            return dir;
        } catch (Exception e) {
            return null;
        }
    }

    private File legacyDir() {
        File pub = publicDir();
        if (pub != null) return pub;
        File base = ctx.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
        File dir = base == null ? new File(ctx.getFilesDir(), "backups") : new File(base, "backups");
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        return dir;
    }

    private List<Item> listFiles() {
        List<Item> out = new ArrayList<>();
        File dir = legacyDir();
        if (dir == null) return out;
        File[] files = dir.listFiles();
        if (files == null) return out;
        for (int i = 0; i < files.length; i++) {
            File f = files[i];
            if (!f.isFile() || !f.getName().startsWith(PREFIX)) continue;
            Item it = new Item();
            it.name = f.getName();
            it.file = f;
            it.savedAt = f.lastModified();
            it.size = f.length();
            out.add(it);
        }
        return out;
    }

    private boolean writeFile(String name, String json) {
        File dir = legacyDir();
        if (dir == null) return false;
        FileOutputStream out = null;
        try {
            out = new FileOutputStream(new File(dir, name));
            out.write(json.getBytes("UTF-8"));
            out.flush();
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (out != null) {
                try {
                    out.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private String readFile(String name) {
        File dir = legacyDir();
        if (dir == null) return null;
        FileInputStream in = null;
        try {
            in = new FileInputStream(new File(dir, name));
            return streamToString(in);
        } catch (Exception e) {
            return null;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private static String streamToString(InputStream in) throws Exception {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
        return buf.toString("UTF-8");
    }

    private static final class Item {
        String name;
        long savedAt;
        long size;
        Uri uri;
        File file;
    }
}
