#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_SDK_ROOT:?Informe o SDK Android com plataforma 35 e Build Tools 35.0.0}"
tools="$ANDROID_SDK_ROOT/build-tools/35.0.0"
platform="$ANDROID_SDK_ROOT/platforms/android-35/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/classes" "$out/dex"
javac --release 8 -classpath "$platform" -d "$out/classes" src/br/com/se7/meuponto/MainActivity.java
jar cf "$out/classes.jar" -C "$out/classes" .
"$tools/d8" --min-api 30 --lib "$platform" --output "$out/dex" "$out/classes.jar"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o "$out/base.apk"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$out/base.apk" "${1:-meu-ponto-unsigned.apk}"
