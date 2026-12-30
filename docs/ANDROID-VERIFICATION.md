# Android verification · 28 October 2026

These results cover only the Android app in `android-app/`. Checks of the earlier web project are
archived in `legacy-web/`. They were recorded before the interface was translated into English; the
53 Flutter tests were run again after the translation (30 December 2026) and pass. The APK has not
been rebuilt since.

## Results

| Check | Outcome |
| --- | --- |
| Flutter tests | **53 tests passed** in 5 files: logic, mock HTTP/HTTPS, controller and 4 widget tests |
| Dart static analysis (`lib test`) | No issues found |
| Dart formatting | 20 files compliant, no change needed |
| Android release build | Completed |
| APK signature | Verified with `apksigner`, v2 signature, local RSA 3072 key |
| APK alignment | `zipalign -c -P 16 4` passed |
| Manifest | `it.nocodbmanager.nocodb_manager`, version `0.1.0`, build `1`, min SDK 26, target SDK 36 |
| Architectures | arm64-v8a, armeabi-v7a, x86_64 |
| Permissions | INTERNET and the internal permission for non-exported receivers; no general file access |

The APK is not distributed: build it from source with `android-app/tool/build-apk.sh`.

Icon update: the APK was rebuilt with the new `mipmap/ic_manager` resource, adaptive for Android 8+
and with mdpi–xxxhdpi PNGs. Resource inclusion, signature and alignment were verified. The Flutter
tests were not repeated for that graphics-only change.

Build environment: Linux, Flutter 3.47.8, Dart 3.13.7, JDK 17, Android SDK / build-tools 36, Gradle
9.3.1. The signing key is private, in `android-app/.signing/`, excluded from Git and from the APK.

## What the tests check

- HTTP consent is mandatory and no network request happens before it.
- Real HTTP connection to a mock server, including LAN addresses, localhost and validated host names.
- URLs with wrong protocols, credentials, queries or fragments are rejected.
- API v2/v3, detection, and fallback only on unsupported endpoints; 401/403 cause no fallback.
- Base and table discovery, including metadata pagination with limits lower than requested.
- Paginated reads and v2/v3 CRUD, read-only mode, system fields and invalid types, update conflicts.
- Complete pagination of data streams without using arbitrary hosts found in `next` links.
- Retries only on reads; write timeouts leave an outcome to verify and are never retried automatically.
- Untrusted self-signed HTTPS certificates are rejected; redirects are blocked without forwarding the token.
- Read cancellation, obsolete responses, table/connection changes, cache invalidation after writes.
- Write errors keep the displayed data, preference operations are serialised and corrupt storage is
  not overwritten while loading.
- Validation of fields, JSON, numbers, dates and filters; search with quoted values and dots in the text.
- Mobile screens: start and settings, HTTP checkbox, connection/base/table/record editing, search
  reset between base and table, persistent HTTP warning in the settings too.

Tests use mock servers and synthetic credentials; no real data was changed. Encrypted storage calls
are tested with a substitute store. The release app uses `flutter_secure_storage` on the device.

## Limits of the verification

**No phone or emulator was connected.** Still to be verified on a device: real start-up, Android
Keystore access, connection to your own network/VPN and smoothness on real data. No hardware
performance benchmark or test on real NocoDB instances is claimed.

This iteration focuses on the data engine, pagination and essential operations. Relation/attachment
editors, import/export, bulk operations, schema changes and advanced local views are not implemented
in the Android interface yet, as the README states.

Single edits check the original values before saving, but the API used here offers no atomic
transaction between read and write. A timeout can happen after the server has applied an operation:
check the state before trying again.
