# Script de uso único: ajusta o seletor de arquivos do APK para aceitar imagens
# (fotos do chamado) sem deixar de aceitar o backup. Roda no workflow
# patch-once.yml, que apaga este arquivo e o próprio workflow depois.
import pathlib
import sys

CAMINHO = pathlib.Path('apk/src/com/techgestor/app/MainActivity.java')
fonte = CAMINHO.read_text(encoding='utf-8')

antigo = """                backupSelection = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                picker.setType("*/*");
                picker.putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/plain", "application/octet-stream"});
"""

novo = """                backupSelection = callback;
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
"""

ajudante = """    /* \"image/*\" chega no acceptTypes quando o <input type=\"file\"> pede imagem. */
    private static boolean isImageRequest(WebChromeClient.FileChooserParams params) {
        String[] types = params == null ? null : params.getAcceptTypes();
        if (types == null) return false;
        for (String type : types) {
            if (type != null && type.toLowerCase().indexOf(\"image\") >= 0) return true;
        }
        return false;
    }

"""

if fonte.count(antigo) != 1:
    sys.exit('ancora do onShowFileChooser nao encontrada exatamente uma vez')
fonte = fonte.replace(antigo, novo)

marcador = '    private void finishBackupSelection(Uri file) {'
if fonte.count(marcador) != 1:
    sys.exit('ancora do finishBackupSelection nao encontrada exatamente uma vez')
fonte = fonte.replace(marcador, ajudante + marcador)

CAMINHO.write_text(fonte, encoding='utf-8')
print('MainActivity.java atualizado')
