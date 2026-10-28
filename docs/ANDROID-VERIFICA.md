# Verifica Android · 28 ottobre 2026

Questi risultati riguardano esclusivamente l’app Android in `android-app/`. Le verifiche del progetto web precedente sono archiviate separatamente in `legacy-web/`.

## Risultati

| Verifica | Esito |
| --- | --- |
| Test Flutter | **53 test superati** in 5 file: logica, HTTP/HTTPS mock, controller e 4 test widget |
| Analisi statica Dart (`lib test`) | Nessun problema rilevato |
| Formattazione Dart | 20 file conformi, nessuna modifica necessaria |
| Build Android release | Completata |
| Firma APK | Verificata con `apksigner`, firma v2, chiave locale RSA 3072 |
| Allineamento APK | `zipalign -c -P 16 4` superato |
| Checksum | Verificato con `sha256sum -c` |
| Manifest | `it.nocodbmanager.nocodb_manager`, versione `0.1.0`, build `1`, min SDK 26, target SDK 36 |
| Architetture | arm64-v8a, armeabi-v7a, x86_64 |
| Permessi | INTERNET e permesso interno per receiver non esportati; nessun accesso generale ai file |

APK: `artifacts/nocodb-manager-android.apk`, **56,616,352 byte**.

SHA-256:

```text
96348616f39f7dc297035bdf5e983846f9694f0056085d14506710b4a96522f1
```

Il checksum si trova anche in `artifacts/nocodb-manager-android.apk.sha256`.

Aggiornamento icona: APK ricompilato con la nuova risorsa `mipmap/ic_manager`,
adattiva per Android 8+ e con PNG mdpi–xxxhdpi. Verificati inclusione delle risorse
nel pacchetto, firma, allineamento e checksum. I risultati dei test Flutter sopra
si riferiscono alla verifica funzionale precedente; per questa modifica alle sole
risorse grafiche non sono stati rieseguiti.

Ambiente di compilazione: Linux, Flutter 3.47.8, Dart 3.13.7, JDK 17, Android SDK / build-tools 36, Gradle 9.3.1. La chiave di firma è conservata privatamente in `android-app/.signing/`, esclusa da Git e dall’APK.

## Cosa verificano i test

- Consenso HTTP obbligatorio e assenza di richieste di rete prima del consenso.
- Connessione HTTP effettiva verso un server mock, inclusi indirizzi URL LAN, localhost e nomi host validati.
- URL con protocolli errati, credenziali, query e frammenti rifiutati.
- API v2/v3, detection e fallback solo su endpoint non supportati; 401/403 non causano fallback.
- Discovery di basi e tabelle, inclusa paginazione dei metadati con limiti inferiori a quelli richiesti.
- Lettura paginata e CRUD v2/v3, sola lettura, campi di sistema e tipi non validi, conflitto di aggiornamento.
- Paginazione completa degli stream dati senza utilizzare host arbitrari presenti nei link `next`.
- Retry soltanto sulle letture; timeout delle scritture con esito da verificare e nessun retry automatico.
- Certificato HTTPS self-signed non attendibile rifiutato; redirect bloccati senza inoltrare il token.
- Annullamento delle letture, risposte obsolete e cambio di tabella/connessione, invalidazione della cache dopo le scritture.
- Errori di scrittura che conservano i dati visualizzati, operazioni serializzate sulle preferenze e storage corrotto non sovrascritto durante il caricamento.
- Validazione dei campi, JSON, numeri, date e filtri; ricerca con valori quotati e punti nel testo.
- Schermate mobili: avvio e impostazioni, checkbox HTTP, connessione/base/tabella/modifica record, reset della ricerca fra base e tabella, avviso HTTP persistente anche nelle impostazioni.

I test usano server mock e credenziali sintetiche; nessun dato reale è stato modificato. Le chiamate alla memoria cifrata sono testate con uno store sostitutivo. L’app release usa `flutter_secure_storage` sul dispositivo Android.

## Confini della verifica

**Nessun telefono o emulatore era collegato** durante il collaudo. Restano da verificare su dispositivo: avvio reale, accesso Android Keystore, collegamento alla propria rete/VPN e fluidità su dati reali. Non viene dichiarato un benchmark di prestazioni hardware né un test su istanze NocoDB reali.

La prima iterazione concentra il lavoro su motore dati, paginazione e operazioni essenziali. Editor relazioni/allegati, import/export, operazioni multiple, modifica schema e viste locali avanzate non sono ancora implementati nell’interfaccia Android. La relativa limitazione è riportata nel README.

Le modifiche singole controllano i valori originali prima del salvataggio, ma le API qui utilizzate non forniscono una transazione atomica fra lettura e scrittura. Un timeout può avvenire dopo che il server ha applicato un’operazione: verificare lo stato prima di riprovare.
