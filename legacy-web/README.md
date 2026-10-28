# NocoDB Manager

Applicazione self-hosted in italiano per amministrare più istanze NocoDB attraverso il backend Next.js. Nessun dataset dimostrativo è incluso nell’applicazione: i mock esistono esclusivamente nei test.

## Avvio locale

Richiede Node.js **22.19 o superiore** e npm. Il lockfile è incluso.

```bash
npm ci
npm run setup
npm run db:generate
npm run db:push
npm run dev
```

`npm run setup` chiede una password amministratore di almeno 12 caratteri, crea la directory `data` e un `.env` con hash bcrypt, chiave AES e segreto delle sessioni casuali. Non sovrascrive un `.env` esistente. Accedi a **http://localhost:3000** con utente `admin` e la password scelta. Nessuna credenziale predefinita è incorporata nel prodotto.

Prima di creare un profilo, modifica l’allowlist in `.env` e riavvia il processo. Il file `.env.example` documenta tutte le variabili. Per cambiare porta imposta `PORT` e aggiorna `APP_ORIGIN`.

Se accedi al Manager da un NAS o da un altro dispositivo LAN, imposta `APP_ORIGIN` con l’URL visibile nel browser, ad esempio `http://192.168.1.20:3000`. È l’indirizzo del **Manager**, indipendente dall’URL NocoDB; un origin diverso viene rifiutato dalla protezione CSRF.

Per la produzione locale:

```bash
npm run build
npm start
```

Lo script di avvio prepara gli asset della build standalone e carica `.env`. Il database deve essere inizializzato con `npm run db:push`. La build usa Webpack, evitando dipendenze da servizi remoti o download di font.

## Collegare NocoDB via HTTPS

Esempio di configurazione server:

```dotenv
NOCODB_ALLOWED_HOSTS=nocodb.example.com:443
NOCODB_PRIVATE_HOSTS=
```

In **Connessioni → Nuova connessione** inserisci nome, URL `https://nocodb.example.com` e API Token. Usa **Testa connessione**, **Salva connessione** e **Connetti**. I certificati TLS sono sempre verificati. Per una CA privata configura la CA attendibile nel processo Node, ad esempio tramite `NODE_EXTRA_CA_CERTS=/percorso/ca.pem`; non disattivare la verifica TLS.

Se il nome HTTPS risolve un IP privato, aggiungi lo stesso `host:porta` anche a `NOCODB_PRIVATE_HOSTS`.

## Collegare NocoDB via HTTP, LAN o Docker

Per autorizzare una destinazione privata sono necessarie **entrambe** le allowlist del server e il consenso HTTP del singolo profilo. Non sono supportati wildcard o proxy verso URL forniti liberamente dal browser.

```dotenv
NOCODB_ALLOWED_HOSTS=192.168.1.100:8080,nocodb:8080,localhost:8080,server-lan:8080
NOCODB_PRIVATE_HOSTS=192.168.1.100:8080,nocodb:8080,localhost:8080,server-lan:8080
```

1. Riavvia Manager dopo aver modificato `.env`.
2. Crea un profilo con l’URL esatto, ad esempio `http://192.168.1.100:8080`.
3. Seleziona **Consenti connessioni HTTP non sicure**, disattivato per impostazione predefinita.
4. Esegui il test, salva e connetti.

Senza consenso, frontend e backend impediscono l’operazione. Con consenso, HTTP viene usato realmente, senza conversione in HTTPS. L’interfaccia mantiene badge e avviso persistente. Un frontend HTTPS può raggiungere NocoDB HTTP perché il browser contatta solo il backend Manager sul proprio origin.

**`localhost` indica il processo/container Manager.** Da un container usa il nome del servizio NocoDB sulla stessa rete Docker oppure l’IP LAN raggiungibile. Esempio per aggiungere una rete Docker preesistente chiamata `nocodb-network`:

```yaml
# compose.network.yml
services:
  manager:
    networks:
      - nocodb
networks:
  nocodb:
    external: true
    name: nocodb-network
```

```bash
docker compose -f docker-compose.yml -f compose.network.yml up -d --build
```

Il nome DNS NocoDB e la sua porta interna devono comparire nelle allowlist.

## Docker Compose

Prepara `.env` con `npm run setup`, oppure copia `.env.example` e configura segreti e hash bcrypt con valori generati autonomamente. Le chiavi vuote non permettono accesso/persistenza delle credenziali.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 manager
```

L’immagine multistage esegue il processo come utente senza privilegi, inizializza SQLite senza accettare perdita dati, include un healthcheck e conserva `/app/data` nel volume `manager_data`. Il servizio usa `restart: unless-stopped`, elimina le capability Linux e imposta `no-new-privileges`.

Non cancellare il volume per aggiornare. Conserva backup del database **insieme alla chiave di cifratura originale**, protetta separatamente. Cambiare `ENCRYPTION_KEY` rende illeggibili i token precedenti. Cambiare `SESSION_SECRET` invalida le sessioni.

### Reverse proxy HTTPS

Imposta:

```dotenv
APP_ORIGIN=https://manager.example.com
COOKIE_SECURE=true
```

Instrada il reverse proxy verso Manager sulla porta interna 3000, preservando `Host` e `Origin`. Configura un limite body di almeno 11 MB per gli upload. Esempio Caddy in `docs/Caddyfile.example`. Il collegamento Manager → NocoDB può continuare a usare HTTP autorizzato.

`ADMIN_PASSWORD_HASH` deve essere racchiuso tra apici singoli in `.env`: così i caratteri `$` di bcrypt non vengono interpretati da Compose.

## Funzionalità disponibili

| Area           | Comportamento implementato                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profili        | Crea, modifica, testa anche prima del salvataggio, duplica, seleziona, disconnetti ed elimina più connessioni. Colore, icona, timeout, tentativi, base preferita e sola lettura per profilo.                        |
| Autenticazione | Un amministratore locale, bcrypt, sessioni server di 8 ore in SQLite, cookie HttpOnly/SameSite Strict, logout e protezione origine sulle scritture.                                                                 |
| API            | Adapter v2/v3 separati, header `xc-token`, normalizzazione dei metadati e record, rilevamento automatico tramite letture. Nessun fallback su 401/403.                                                               |
| Esplorazione   | Gerarchia connessione/base/tabella/vista, ricerca tabelle, selettori, metadati aggiornabili, preferiti e recenti persistiti in SQLite.                                                                              |
| Record         | Lettura paginata server, creazione, modifica nel pannello laterale e nelle celle, duplicazione, eliminazione confermata, selezione e modifica/eliminazione a lotti da 10.                                           |
| Griglia        | TanStack Table, resize, riordino, visibilità, colonne bloccate, selezione pagina, copia valori, navigazione con frecce/Invio.                                                                                       |
| Query          | Ricerca server nei campi testuali, filtri AND/OR, confronti testo/numero/data/vuoto, ordinamenti multipli con Shift+clic, preferenze e filtri salvabili localmente.                                                 |
| Editor         | Testo, testo lungo, numeri, decimali, valuta, percentuale, checkbox, date/orari, email, URL, telefono, select, multiselect e JSON. Campi calcolati/sistema in sola lettura.                                         |
| Relazioni      | Lettura collegamenti, ricerca paginata nella tabella correlata, aggiunta/rimozione e apertura del record correlato quando i metadati identificano la tabella.                                                       |
| Allegati       | Upload multiplo e drag & drop sequenziale, limite 10 MB/file, allowlist MIME, anteprima immagini, rimozione dalla cella e download attraverso backend autenticato. Upload v2 multipart e v3 base64 su record/campo. |
| Viste          | Tabella e viste locali gallery, Kanban con trascinamento e calendario mensile; form locale per creazione. Se disponibili, selezione delle viste native per leggere i record con `viewId`.                           |
| Schema         | Creazione/rinomina/eliminazione tabelle, creazione di campi semplici, rinomina ed eliminazione campi. Conferme per eliminazioni strutturali.                                                                        |
| Import         | CSV/JSON/XLSX, anteprima, mappatura univoca, conversione dei tipi, conferma, lotti, avanzamento e report scaricabile. Massimo 5.000 righe/file.                                                                     |
| Export         | CSV/JSON/XLSX attraverso tutte le pagine, filtri e ordinamenti inclusi, generazione server in streaming. CSV protetto dalle formule dei fogli elettronici.                                                          |
| Workspace      | Dashboard con soli conteggi effettivamente ottenuti, errori recenti, tema chiaro/scuro, responsive e preferenze.                                                                                                    |

Scorciatoie: **Ctrl/Cmd K** ricerca record; **Ctrl/Cmd R** aggiornamento mentre il focus non è in un editor; **Alt N** nuovo record. Le frecce spostano il focus tra le celle e Invio apre l’editor.

## Sicurezza

- I token memorizzati non vengono mai restituiti al browser. AES-256-GCM usa un nonce casuale e un tag di autenticazione; `ENCRYPTION_KEY` resta fuori dal database.
- Tutte le operazioni applicative, inclusi upload/download, richiedono una sessione. L’healthcheck espone solo lo stato del database.
- Host/porte sono confrontati esattamente. Il DNS viene risolto per ogni tentativo, tutti gli indirizzi risultanti sono validati e il socket usa gli indirizzi verificati. Le destinazioni private richiedono autorizzazione separata. Metadata cloud, indirizzi riservati e redirect sono bloccati.
- Il backend costruisce esclusivamente endpoint NocoDB conosciuti. Il proxy allegati accetta record/campo/indice, controlla il file nella risposta NocoDB e limita origin e percorsi di download.
- Le scritture non hanno retry automatici. Le letture ritentano solo errori transitori, entro il limite del profilo.
- Il profilo di sola lettura è applicato nel backend anche a schema, relazioni e upload.
- Zod valida gli input; limiti sul body impediscono upload/JSON senza limite. I log applicativi contengono categoria e tipo errore, senza token, body o stack trace.
- Il rate limiter è in memoria: 20 tentativi login/minuto globali e 200 richieste/minuto/sessione. Questa distribuzione è pensata per **una singola replica**.

## Compatibilità e limiti espliciti

1. Gli endpoint sono basati sulle specifiche ufficiali [Data v2](https://nocodb.com/apis/v2/data), [Meta v2](https://nocodb.com/apis/v2/meta), [Data v3](https://nocodb.com/apis/v3/data), [Meta v3](https://nocodb.com/apis/v3/meta) e sullo schema upstream verificato durante lo sviluppo. I test usano mock: una certificazione su ogni release/licenza reale non è inclusa.
2. La disponibilità delle viste native viene verificata con richieste di sola lettura. Le autorizzazioni per scritture/schema/relazioni/upload non possono essere provate senza scrivere: NocoDB le verifica all’operazione. Un rifiuto di funzionalità/permesso viene ricordato per cinque minuti e disabilita il relativo gruppo di comandi. Non vengono aggirati permessi o licenze.
3. Le viste locali operano **sulla pagina caricata**, non su tutta la tabella, e non modificano configurazioni native. Non sono implementate creazione o modifica delle viste native.
4. La gestione dello schema copre i campi semplici elencati nell’interfaccia e la rinomina. Non include conversioni distruttive di tipo, configurazione di formule/lookup/rollup, creazione di relazioni o amministrazione di sorgenti SQL, utenti e licenze.
5. Le scritture v2 richiedono una singola chiave primaria riconosciuta nei metadati. Le tabelle v2 senza chiave o con chiave composta restano consultabili. Le opzioni select/multiselect devono già esistere in NocoDB.
6. Gli allegati devono essere ospitati sull’origin NocoDB in percorsi di download consentiti. URL S3/CDN su origin diversi sono rifiutati; non esiste un proxy pubblico. La rimozione scollega il file dal record, non garantisce la cancellazione fisica nello storage. Gli allegati si caricano dopo aver creato il record.
7. I campi User, Geometry e Button sono consultabili; l’app non fornisce editor dedicati. I campi di sistema e calcolati sono in sola lettura.
8. La verifica preventiva dei valori originali rileva conflitti comuni nelle modifiche singole, ma non è un compare-and-swap atomico: le API NocoDB non offrono qui una transazione fra lettura e scrittura. Le modifiche a lotti non hanno rollback atomico. Dopo timeout/errori, verificare il report e i dati prima di riprovare.
9. Importazioni da 5.000 righe e allegati da 10 MB sono limiti deliberati. L’importazione è sincrona nell’interfaccia, valida i tipi prima della conferma e riceve la validazione definitiva del backend/NocoDB per ogni lotto. Un errore di lotto non implica automaticamente che nessuna riga sia stata applicata.
10. Il conteggio totale dei record si mostra solo se restituito dall’API; non vengono inventati conteggi o grafici. La connessione selezionata indica il profilo in uso; il test è una verifica puntuale, non un monitor di disponibilità continuo.
11. Lingua disponibile: italiano. Sicurezza, logging, credenziali amministratore e allowlist si configurano sul server. La UI mostra tali impostazioni senza offrire modifiche alle variabili d’ambiente.

## Verifiche

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

I test di integrazione avviano server HTTP NocoDB mock su porte temporanee e usano `/tmp/ncm-unit-test.db`. Gli E2E avviano la build di produzione su `localhost:3100`, un mock su `127.0.0.1:48771` e un database in una directory temporanea dedicata, rimossa all’uscita. Non puntano a istanze reali. Le credenziali presenti nei test sono esclusivamente sintetiche.

Copertura: consenso HTTP, SSRF/allowlist/DNS rebinding, cifratura/manomissione, sessioni/CSRF, rilevamento API e 401/403, CRUD e conflitti, paginazione v2/v3 con limiti effettivi, sola lettura, timeout/retry, relazioni, upload/download, anteprima import e export CSV/JSON/XLSX. Playwright verifica i flussi principali e il layout mobile.

Per verificare anche il container senza coinvolgere istanze reali:

```bash
docker build -t nocodb-manager:verify .
node tests/docker-smoke.mjs
```

Lo smoke test crea e rimuove esclusivamente un container e un volume temporanei dedicati. Verifica login, protezione delle API, healthcheck, utente non root e persistenza dopo riavvio.

La matrice dei risultati effettivamente eseguiti è in [docs/VERIFICA.md](docs/VERIFICA.md).

## Struttura

```text
src/app/                  App Router, layout e route interne
src/components/           Moduli del workspace, griglia, editor, import e viste
src/components/ui/        Primitive shadcn/ui su Radix
src/lib/nocodb/            Adapter v2/v3, normalizzazione, trasporto, capability, export
src/lib/security/          Sessioni, cifratura, SSRF, limiti body e rate limiting
src/lib/validations/       Schemi Zod e validazione dei record
prisma/                   Schema SQLite
scripts/                  Setup e avvio standalone
tests/                   Test unitari, integrazione HTTP e Playwright
```

Gli adapter condividono i tipi interni; il trasporto è iniettabile nei test. TanStack Query gestisce cache e invalidazione, TanStack Table la griglia, React Hook Form/Zod i profili, Zustand la selezione del workspace e del tema. SQLite conserva profili, sessioni, preferenze ed errori. Il browser non conosce le credenziali salvate.
