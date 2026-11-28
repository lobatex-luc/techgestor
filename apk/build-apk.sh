#!/usr/bin/env bash
# Compila o APK do TechGestor (WebView) sem Gradle: aapt2 + javac + d8 + apksigner.
# Requisitos: JAVA_HOME com JDK 17 e Android SDK com platforms;android-34 e build-tools;34.0.0.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK_ROOT:-/tmp/android/sdk}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
JAVA_HOME="${JAVA_HOME:-/tmp/android/jdk-17.0.21.1+2}"
PATH="$JAVA_HOME/bin:$PATH"

OUT="$ROOT/build"
rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/assets/www"

echo "== assets =="
cp "$ROOT/../techgestor/index.html" "$ROOT/../techgestor/styles.css" "$ROOT/../techgestor/app.js" "$OUT/assets/www/"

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
  --version-code 1 \
  --version-name "1.0" \
  --auto-add-overlay

echo "== dex no apk =="
(cd "$OUT" && zip -q -j base.apk classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "== assinatura =="
KS="$ROOT/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias androiddebugkey -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass android -keypass android \
    -dname "CN=TechGestor, O=TechGestor, C=BR" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey --min-sdk-version 24 \
  --out "$ROOT/../TechGestor-1.0.apk" "$OUT/aligned.apk"

"$BT/apksigner" verify --print-certs "$ROOT/../TechGestor-1.0.apk"
echo "== OK: $ROOT/../TechGestor-1.0.apk =="
ls -lh "$ROOT/../TechGestor-1.0.apk"
