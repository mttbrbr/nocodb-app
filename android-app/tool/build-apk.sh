#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
flutter_bin="${FLUTTER_BIN:-flutter}"
java_bin="${JAVA_HOME:+$JAVA_HOME/bin/}keytool"
mkdir -p .signing
chmod 700 .signing
if [[ ! -f .signing/key.properties ]]; then
  if [[ -e .signing/release.jks ]]; then
    echo 'Chiave esistente senza proprietà: ripristina key.properties prima di compilare.' >&2
    exit 1
  fi
  signing_password="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  export NCM_SIGNING_PASS="$signing_password"
  "$java_bin" -genkeypair -keystore .signing/release.jks -storepass:env NCM_SIGNING_PASS -keypass:env NCM_SIGNING_PASS -alias nocodb-manager -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=NocoDB Manager, O=Local Android App, C=IT'
  umask 077
  cat > .signing/key.properties <<PROPERTIES
storeFile=../.signing/release.jks
storePassword=$signing_password
keyAlias=nocodb-manager
keyPassword=$signing_password
PROPERTIES
  chmod 600 .signing/release.jks .signing/key.properties
  unset NCM_SIGNING_PASS signing_password
fi
"$flutter_bin" pub get
"$flutter_bin" build apk --release "$@"
mkdir -p ../artifacts
cp build/app/outputs/flutter-apk/app-release.apk ../artifacts/nocodb-manager-android.apk
chmod 644 ../artifacts/nocodb-manager-android.apk
(cd ../artifacts && sha256sum nocodb-manager-android.apk > nocodb-manager-android.apk.sha256)
printf '\nAPK: %s/artifacts/nocodb-manager-android.apk\n' "$(cd .. && pwd)"
