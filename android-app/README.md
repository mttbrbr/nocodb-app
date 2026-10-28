# NocoDB Manager Android

Client Android Flutter che accede direttamente al tuo server NocoDB. Il database resta sul server; il dispositivo conserva solo impostazioni cifrate e una cache RAM limitata.

Installazione, architettura, funzioni disponibili e comandi: [README principale](../README.md).

```bash
flutter pub get
flutter analyze
flutter test
./tool/build-apk.sh
```

L’APK viene copiato in `../artifacts/nocodb-manager-android.apk`. La chiave di firma locale in `.signing/` va conservata privatamente per gli aggiornamenti.
