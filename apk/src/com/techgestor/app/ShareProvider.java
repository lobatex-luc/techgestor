package com.techgestor.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Provider mínimo de arquivos, sem dependências (o build não usa Gradle nem
 * AndroidX, então não há FileProvider). Serve os arquivos gravados em
 * cacheDir/share, para que o PDF e o backup possam ser compartilhados também
 * no Android 7–9, onde MediaStore.Downloads ainda não existe.
 *
 * Não é exportado: só recebe acesso pelo grant de leitura do Intent.
 */
public class ShareProvider extends ContentProvider {

    public static final String AUTHORITY = "com.techgestor.app.files";
    private static final String DIR = "share";

    @Override
    public boolean onCreate() {
        return true;
    }

    private File fileFor(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name == null || name.length() == 0) return null;
        if (name.contains("..") || name.contains("/") || name.contains("\\")) return null;
        File dir = new File(getContext().getCacheDir(), DIR);
        return new File(dir, name);
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = fileFor(uri);
        if (file == null || !file.isFile()) throw new FileNotFoundException(String.valueOf(uri));
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File file = fileFor(uri);
        if (file == null || !file.isFile()) return null;
        String[] cols = projection != null
                ? projection
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = file.getName();
            else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = file.length();
            else row[i] = null;
        }
        cursor.addRow(row);
        return cursor;
    }

    /** O tipo vem do nome do arquivo: os apps que leem o stream nem sempre usam o do Intent. */
    @Override
    public String getType(Uri uri) {
        File file = fileFor(uri);
        String name = file != null ? file.getName().toLowerCase() : "";
        if (name.endsWith(".pdf")) return "application/pdf";
        if (name.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
