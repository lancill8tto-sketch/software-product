# PREVENTIVO OK — procedura di verifica operativa riservata (candidato)

Il controllo in sola lettura non avvia il server e non usa credenziali, rete, Paddle o Brevo. Non emette, modifica o annulla pagamenti, token, ordini o richieste. Non legge PDF, testi del preventivo, recapiti, hash di contatto, chiavi o contenuti delle ricevute. Gli identificativi di ordine, transazione e pratica rimangono comunque dati riservati: non pubblicare l'output, non inviarlo in chat e non inserirlo nel repository.

Sul PC Windows del gestore, dalla cartella backend-commerce della revisione collaudata:

```powershell
node.exe .\operator-review.mjs "F:\MYTICS_PRIVATE\PREVENTIVO_OK_LIVE\live-orders.db"
```

Non serve arrestare il server. Il database deve esistere e avere lo schema attuale. Se la lettura fallisce, non creare o riparare il database con questo comando. La vista è uno snapshot: le operazioni concorrenti successive non sono rappresentate. Ogni elenco contiene al massimo 100 righe, mentre totals indica la numerosità completa. Il superamento del limite richiede revisione operativa dedicata, non modifica SQL improvvisata.

## Flusso del gestore (da approvare prima del lancio)

1. Controllo delle code all'inizio e durante la giornata lavorativa; priorità alle richieste di recesso e rimborso. Assegnare un responsabile e un sostituto; definire recapiti, orari e tempi di risposta nelle condizioni approvate.
2. Support: verificare il riferimento ordine, lo stato e l'identità tramite i canali autorizzati. Per recesso inviare conferma durevole secondo la procedura legale approvata; non imporre il download del rapporto. Non considerare la ricevuta della pratica equivalente al rimborso.
3. Notifications: gli eventi in review richiedono confronto con Paddle LIVE per prodotto, transazione, prezzo, stato e aggiustamenti. Gli eventi pending scaduti possono essere ancora in elaborazione. Non reinviare webhook o creare nuovi pagamenti alla cieca; non sbloccare ordini ambigui. Il riferimento a un prodotto estraneo richiede evidenza positiva.
4. Receipts: per invio dubbio consultare log Brevo e stato ordine attraverso i canali autorizzati. Non reinviare automaticamente una conferma, non esporre il payload. Una risposta positiva della API Brevo non prova la consegna al destinatario.
5. Orders: creating può essere un checkout in corso; manual_review o late_payment_review richiedono verifica con Paddle. Nessuna seconda transazione senza verifica della precedente. Rimborsi gestiti esclusivamente tramite il procedimento Paddle autorizzato; verificare l'aggiustamento e la revoca del download.
6. Conservare traccia riservata di evidenze, decisioni, comunicazioni e risoluzioni secondo retention approvata; non copiare il ledger in chiaro e non modificare direttamente SQLite. Il report non permette di chiudere una pratica. Per presa in carico, chiusura e riapertura con audit utilizzare esclusivamente admin-support.mjs secondo README.md; la conferma dell'effettivo esito e la riconciliazione restano separate.

## Limiti

Non è un'autorizzazione commerciale né un pannello pubblico. Non sostituisce la verifica effettiva della consegna delle conferme P06E, una procedura di riconciliazione verificata con dati reali, approvazione legale e retention, o il collaudo con transazioni reali dopo autorizzazione. Non modifica release-policy.json. Non riavviare o aggiornare il servizio già operativo per usare il solo report. 

P09/P06E: la coda support include open e in_review; lo stato della conferma è visibile e la coda confirmations evidenzia sending/review anche se la pratica risulta chiusa. Nessun contenuto email è incluso. Le code non devono essere pubblicate o condivise. Il report è la vista di triage; admin-support.mjs gestisce le transizioni autorizzate con audit.
