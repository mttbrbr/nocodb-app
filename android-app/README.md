# NocoDB Manager Android

Flutter Android client that accesses your NocoDB server directly. The database stays on the server;
the device only keeps encrypted settings and a small RAM cache.

Installation, architecture, features and commands: [main README](../README.md).

```bash
flutter pub get
flutter analyze
flutter test
./tool/build-apk.sh
```

The APK is copied to `../artifacts/nocodb-manager-android.apk`. Keep the local signing key in
`.signing/` private: it is needed for updates.
