# Verifica implementazione

Verifica conclusa il **28 ottobre 2026**. Tutti i test dati usano mock NocoDB e database SQLite temporanei. Nessuna istanza NocoDB reale è stata contattata o modificata.

## Risultati riproducibili

| Comando / controllo                                                         | Risultato                                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run lint`                                                              | Superato, senza errori o warning                                                                      |
| `npm run typecheck`                                                         | Superato, TypeScript strict                                                                           |
| `npm run format:check`                                                      | Superato                                                                                              |
| `npm test`                                                                  | **51 test superati, 3 file**                                                                          |
| `npm run build`                                                             | Build di produzione completata, App Router e route dinamica API                                       |
| `npm run test:e2e`                                                          | **2 test Chromium superati**, desktop e mobile                                                        |
| `docker build -t nocodb-manager:verify .`                                   | Immagine multistage costruita su Node 22                                                              |
| `node tests/docker-smoke.mjs`                                               | Healthcheck, login, API protette, utente non root e persistenza SQLite/sessione dopo restart superati |
| `docker compose --env-file .env.example config --no-env-resolution --quiet` | Configurazione Compose valida                                                                         |
| Audit npm durante installazione e prune Docker                              | **0 vulnerabilità segnalate**                                                                         |

Ambiente locale di verifica: Linux, Node.js 26.11.1, npm 12.2.1. Immagine runtime: `node:22-bookworm-slim`. Il progetto richiede Node.js >= 22.19.

Immagine locale costruita: **`nocodb-manager:verify`**, ID breve **`714540e4c5c8`**. Non è stata pubblicata su registry. I container e i volumi degli smoke test sono stati rimossi dallo script.

## Flussi coperti

- HTTP/HTTPS: consenso HTTP disattivato per default, rifiuto senza consenso, connessione HTTP realmente effettuata quando autorizzata, avviso persistente nell’interfaccia.
- SSRF: host/porta esatti, autorizzazione separata per reti private, controllo di tutti gli IP risolti e del DNS a richieste successive, IPv4 mappato in IPv6, metadata cloud IPv4/IPv6, redirect rifiutati.
- TLS: certificato self-signed non attendibile effettivamente rifiutato da un server HTTPS mock.
- Token: cifratura AES-256-GCM, nonce casuali, rilevamento manomissione, chiave mancante, credenziali escluse dalle risposte dei profili, test transitorio senza persistenza.
- API: rilevamento v3 e fallback v2 soltanto su risposta di incompatibilità; nessun fallback per 401/403. Metadati normalizzati, flag readonly rispettato, rinomina v2 con nome fisico conservato.
- Dati: CRUD v2/v3, rifiuto di tipi errati/campi di sola lettura, conflitto di modifica, cancellazione e record non più esistente.
- Paginazione: pagine v2 con offset effettivo e v3 con next/page, compreso limite server inferiore a quello richiesto.
- Affidabilità: timeout, retry delle letture e assenza di retry automatici sulle scritture, errori di permesso e modalità di sola lettura applicata dal backend.
- Relazioni: collegamento, lettura e scollegamento su server mock.
- File: dimensioni/MIME, upload v2 multipart e v3 base64, download autenticato dal backend.
- Import/export: anteprima senza scrittura, export CSV/JSON/XLSX attraverso tutte le pagine e protezione formule CSV.
- E2E: login, profilo HTTP e checkbox, connessione, navigazione basi/tabelle, paginazione, ricerca, filtri, creazione/modifica/eliminazione, upload, import CSV con conferma, download CSV, gallery/Kanban/calendario, dark mode, navigazione e impostazioni mobile, logout.

Le schermate dell’ultima esecuzione sono prodotte in `test-results/workspace-desktop.png` e `test-results/workspace-mobile.png`. Trace e report dei test restano nei percorsi Playwright standard; questi artefatti sono esclusi da Git.

## Architettura controllata

Browser → route autenticata Next.js → validazione del profilo e allowlist → risoluzione DNS e verifica IP → socket verso IP verificato → NocoDB.

I profili persistono token AES-256-GCM; le API interne li rimuovono dalle risposte. Le sessioni sono opache e il database conserva soltanto l’hash HMAC del cookie. Le chiavi restano nell’ambiente server. Il browser non effettua richieste dirette a NocoDB.

## Confini della verifica

I mock verificano il contratto implementato, non certificano tutte le release, licenze e sorgenti SQL di NocoDB. Endpoint e formati sono stati confrontati con le specifiche ufficiali; il requisito `table_name` della rinomina v2 è stato controllato anche nel [servizio ufficiale upstream](https://github.com/nocodb/nocodb/blob/develop/packages/nocodb/src/services/tables.service.ts).

Non sono state eseguite operazioni distruttive su istanze reali. Le viste locali riguardano la pagina corrente; le viste native sono integrate in lettura. Conversioni di tipo, configurazione di campi avanzati e proxy di allegati S3/CDN esterni non sono inclusi. Tutte le limitazioni operative sono descritte nel README.

Il workflow GitHub Actions è incluso in `.github/workflows/ci.yml`; la sua esecuzione remota non fa parte delle verifiche locali sopra riportate.
