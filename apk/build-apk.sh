#!/usr/bin/env bash
# Compila o APK do TechGestor (WebView) sem Gradle: aapt2 + javac + d8 + apksigner.
# Requisitos: JAVA_HOME com JDK 17 e Android SDK com platforms;android-34 e build-tools;34.0.0.
#
# Versão: lida de VERSION (linha 1 = nome, linha 2 = versionCode).
# Assinatura: use um keystore de release (obrigatório para atualizar sem desinstalar):
#   TECHGESTOR_KEYSTORE_B64=... TECHGESTOR_KEYSTORE_PASSWORD=... \
#   TECHGESTOR_KEY_ALIAS=... TECHGESTOR_KEY_PASSWORD=... bash apk/build-apk.sh
# Sem essas variáveis o build cai no keystore de debug e o APK não instala por cima
# de uma versão assinada com a chave de release.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK_ROOT:-/tmp/android/sdk}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
JAVA_HOME="${JAVA_HOME:-/tmp/android/jdk-17.0.21.1+2}"
PATH="$JAVA_HOME/bin:$PATH"

VERSION_FILE="$ROOT/../VERSION"
VERSION_NAME="$(sed -n '1p' "$VERSION_FILE" 2>/dev/null | tr -d '[:space:]')"
VERSION_CODE="$(sed -n '2p' "$VERSION_FILE" 2>/dev/null | tr -d '[:space:]')"
VERSION_NAME="${VERSION_NAME:-2.0.4}"
VERSION_CODE="${VERSION_CODE:-6}"
APK_OUT="$ROOT/../TechGestor-$VERSION_NAME.apk"

# A versão exibida no app vem de techgestor/version.js: se divergir de VERSION,
# o build para aqui em vez de publicar um APK com número errado.
APP_VERSION_JS="$(sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p" "$ROOT/../techgestor/version.js" 2>/dev/null | head -1)"
if [ "$APP_VERSION_JS" != "$VERSION_NAME" ]; then
  echo "ERRO: techgestor/version.js diz '$APP_VERSION_JS' e VERSION diz '$VERSION_NAME'." >&2
  echo "Atualize os dois antes de compilar." >&2
  exit 1
fi

OUT="$ROOT/build"
rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/assets/www"

echo "== assets (v$VERSION_NAME, versionCode $VERSION_CODE) =="
cp "$ROOT"/../techgestor/* "$OUT/assets/www/"

echo "== javac =="
javac -source 8 -target 8 -bootclasspath "$PLATFORM" -d "$OUT/classes" \
  $(find "$ROOT/src" -name '*.java')

echo "== d8 =="
"$BT/d8" --lib "$PLATFORM" --min-api 24 --output "$OUT" $(find "$OUT/classes" -name '*.class')

echo "== aapt2 =="
"$BT/aapt2" compile --dir "$ROOT/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -A "$OUT/assets" \
  -R "$OUT/res.zip" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay

echo "== dex no apk =="
(cd "$OUT" && zip -q -j base.apk classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "== assinatura =="
KS="$ROOT/release.keystore"
if [ -n "${TECHGESTOR_KEYSTORE_B64:-}" ]; then
  printf '%s' "$TECHGESTOR_KEYSTORE_B64" | base64 -d > "$KS"
fi
STORE_PASS="${TECHGESTOR_KEYSTORE_PASSWORD:-}"
KEY_ALIAS="${TECHGESTOR_KEY_ALIAS:-}"
KEY_PASS="${TECHGESTOR_KEY_PASSWORD:-$STORE_PASS}"

if [ -f "$KS" ] && [ -n "$STORE_PASS" ] && [ -n "$KEY_ALIAS" ]; then
  echo "   keystore de release: $KS"
  "$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$STORE_PASS" --key-pass "pass:$KEY_PASS" \
    --ks-key-alias "$KEY_ALIAS" --min-sdk-version 24 \
    --out "$APK_OUT" "$OUT/aligned.apk"
else
  echo "   AVISO: sem keystore de release configurado — assinando com debug."
  echo "   APK de debug só instala com desinstalação da versão anterior."
  KS="$ROOT/debug.keystore"
  if [ ! -f "$KS" ]; then
    keytool -genkeypair -keystore "$KS" -alias androiddebugkey -keyalg RSA -keysize 2048 \
      -validity 10000 -storepass android -keypass android \
      -dname "CN=TechGestor, O=TechGestor, C=BR" >/dev/null 2>&1
  fi
  "$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias androiddebugkey --min-sdk-version 24 \
    --out "$APK_OUT" "$OUT/aligned.apk"
fi

"$BT/apksigner" verify --print-certs "$APK_OUT"
echo "== OK: $APK_OUT =="
ls -lh "$APK_OUT"
