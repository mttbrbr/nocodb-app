# Icona NocoDB Manager

Icona generata con lo strumento integrato `imagegen`: database a tre livelli,
verde petrolio coerente con il tema dell’app, dettagli menta e bianchi, senza testo.

- `nocodb-manager-source.png`: originale generato, 1254 × 1254 pixel.
- `nocodb-manager-1024.png`: esportazione quadrata 1024 × 1024 pixel.
- `prompt.txt`: prompt completo usato per la generazione.

Il manifest usa `@mipmap/ic_manager`. L’icona adattiva Android 8+ usa
`mipmap-anydpi-v26/ic_manager.xml` e l’immagine in `drawable-nodpi`.
Il simbolo rimane nella zona centrale per adattarsi alle maschere del launcher.
Sono incluse anche le esportazioni PNG mdpi–xxxhdpi da 48 a 192 pixel.
Le risorse precedenti `ic_launcher` sono conservate.

Per aggiornare l’APK con l’icona: `cd android-app && ./tool/build-apk.sh`.
