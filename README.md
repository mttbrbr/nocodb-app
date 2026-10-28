# NocoDB Manager · Android

App Android autonoma, con interfaccia italiana semplice e minimale. Il telefono comunica **direttamente con le API di NocoDB**. NocoDB e il database rimangono sul tuo server.

L’icona usa un database bianco e menta su verde petrolio, con formato adattivo per il launcher Android. Originale, PNG 1024 × 1024 e prompt sono in [android-app/design/app-icon](android-app/design/app-icon/README.md).

**Non servono Docker, Node.js, un backend Manager o un database sul telefono.** L’app conserva soltanto profili e preferenze nella memoria cifrata del dispositivo; le pagine di record rimangono in una cache RAM limitata.

## Installare l’app

L’APK compilato si trova in:

```text
artifacts/nocodb-manager-android.apk
```

Copia il file sul telefono, aprilo e autorizza l’installazione da quella sorgente quando Android lo richiede. È una build release firmata localmente, installabile su **Android 8.0 o superiore**. Non è una pubblicazione sul Play Store.

1. Apri **Connessioni → Aggiungi connessione**.
2. Inserisci il nome, l’URL dell’istanza NocoDB e il token API.
3. Usa **Testa connessione**, salva e premi **Connetti**.
4. Apri una base, una tabella e un record.

### HTTPS e HTTP in LAN

- HTTPS: ad esempio `https://nocodb.example.com`. I certificati TLS vengono verificati normalmente; l’app non ignora certificati scaduti o non attendibili.
- HTTP: ad esempio `http://192.168.1.100:8080`. Devi selezionare **Consenti connessioni HTTP non sicure** nel singolo profilo. Senza consenso la richiesta viene bloccata prima di aprire una connessione. Un avviso rimane visibile durante l’uso.
- Da Android, `localhost` identifica **il telefono**. Per raggiungere NocoDB sul PC/NAS usa l’IP LAN o un nome DNS raggiungibile dal telefono. Un nome di servizio Docker come `nocodb` normalmente non è risolto dalla rete del telefono.
- Se sei fuori dalla rete locale, usa un dominio HTTPS raggiungibile o la tua VPN.

Le chiamate usano socket Dart nativi e passano tutte dal client che verifica il consenso del profilo. Non è una WebView; non c’è mixed content del browser. Non viene abilitato globalmente `usesCleartextTraffic=true` e non vengono aggirati controlli TLS.

## Funzioni di questa iterazione

- Profili multipli cifrati: creazione, modifica, duplicazione, eliminazione e disconnessione.
- API v2/v3 e rilevamento automatico tramite letture; nessun fallback su errori 401/403.
- Base preferita per token con accesso limitato, timeout e tentativi configurabili.
- Navigazione basi/tabelle, informazioni sui campi e selezione delle viste native disponibili.
- Lettura paginata, creazione, modifica, duplicazione e cancellazione confermata dei record.
- Modalità sola lettura applicata nel client dati, validazione dei campi e controllo preventivo dei conflitti nelle modifiche singole.
- Ricerca con debounce, filtri AND/OR e ordinamenti multipli lato server.
- Elenco virtualizzato e vista tabella orizzontale, tema chiaro/scuro/sistema e layout per telefono/tablet.
- Annullamento delle letture obsolete, protezione dalle risposte di una tabella precedente, cache RAM limitata a otto pagine e invalidazione dopo le scritture.
- Errori comprensibili e nessun retry automatico delle scritture. I valori del form rimangono disponibili se il salvataggio fallisce.
- Protezione delle modifiche non salvate quando si chiude il form.

La priorità di questa iterazione è il motore dati e il flusso di lavoro essenziale. **Non sono ancora portati nell’interfaccia Android**: modifica dello schema, editor delle relazioni, upload/download allegati, import/export, operazioni multiple, Kanban e calendario. Relazioni, allegati e campi non modificabili possono essere consultati come valori restituiti da NocoDB. Non ci sono comandi finti per queste funzioni.

## Codice e verifiche

```text
android-app/lib/core/     Modelli, errori, consenso HTTP, validazione e query
android-app/lib/data/     Trasporto HTTP nativo, adapter API e memoria cifrata
android-app/lib/state/    Coordinamento richieste, cache e salvataggi
android-app/lib/ui/       Schermate Material essenziali
android-app/test/         Test unitari, HTTP/HTTPS mock, stato e widget
android-app/tool/         Compilazione e firma APK
```

Per sviluppare: Flutter con Dart >= 3.11, JDK 17, Android SDK 36 e build-tools installati. L’ambiente usato per la verifica è documentato in [docs/ANDROID-VERIFICA.md](docs/ANDROID-VERIFICA.md).

```bash
cd android-app
flutter pub get
flutter analyze
flutter test
dart format --output=none --set-exit-if-changed lib test
./tool/build-apk.sh
```

Lo script genera alla prima esecuzione una chiave di firma locale in `android-app/.signing/`, esclusa da Git, e la riutilizza per gli aggiornamenti. **Conserva privatamente quella directory:** perderla impedisce di aggiornare l’app già installata con la stessa firma. Nessuna password di firma è hardcoded nel sorgente o stampata dallo script.

I token dell’app sono cifrati tramite `flutter_secure_storage` con protezione Android Keystore. Backup e trasferimento automatico dei dati sensibili sono esclusi. Nessuna credenziale reale viene inclusa nell’APK.

Il confronto dei valori originali prima di una modifica rileva conflitti comuni, ma non è una transazione atomica fra lettura e scrittura. Dopo un timeout di scrittura l’app invita a verificare i dati sul server prima di riprovare.

## Progetto web precedente

Il progetto web iniziale è conservato separatamente in `legacy-web/`. Non viene compilato nell’APK e non è richiesto per usare l’app Android. La documentazione e i risultati del vecchio progetto sono nel suo README e non descrivono le funzioni della nuova app.
