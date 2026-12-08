# PREVENTIVO OK — stato unico di chiusura precommerciale
Data: 8 dicembre 2026. Prezzo previsto: EUR 15 IVA inclusa, acquisto singolo. Prodotto distinto da TEAM ORGANIZER PRO. Nessuna vendita autorizzata.
## Baseline verificata
Ramo feat/preventivo-ok-p02-integrated, codice e9a8821844c85fce6f0782ebf9ecb3918fa78571.
- P06 test cumulativi: https://github.com/lancill8tto-sketch/software-product/actions/runs/48047027144 — success.
- P08 browser e integrazione: https://github.com/lancill8tto-sketch/software-product/actions/runs/48047027209 — success, con provider simulati.
- P09 triage: https://github.com/lancill8tto-sketch/software-product/actions/runs/48045392081 — success.
- Manifest dei cataloghi pubblico e del ramo: vuoto al controllo. Release policy: sales_allowed false.
- Questi risultati non attestano un deploy, un pagamento reale, consegna email reale, licenze dei prezzari o conformità legale.
## Funzionalità da congelare
Importazione, OCR, conferma trascrizione, analisi, confronto, report, checkout, recupero, accettazioni versionate, coda notifiche, richieste assistenza e registro. Nessuna estensione funzionale prima del lancio, salvo correzioni necessarie a sicurezza o requisiti di rilascio.
## Blocchi residui, in ordine
1. P01: revisione per fonte, territorio e singola edizione; licenza/riuso e attribuzione, qualità, copertura e vigenza. Preparare i cataloghi privati approvati e manifest coerenti; nessun catalogo senza evidenza. Verificare nuovamente vigenza al lancio 2027. Non interpretare la presa visione di fonti alternative come permesso di riuso.
2. Fiscale e legale: P.IVA, identificazione del titolare, recapito esistente, condizioni, recesso effettivo, informativa, fornitori, retention e approvazioni documentate. Non compilare release-policy con valori inventati. Allineare il bundle approvato e conservarne hash e versione. Vedere le bozze P06.
3. Chiusura tecnica di produzione: valutare persistenza/rate limit e proxy attendibile, audit dipendenze e renderer, permessi e cifratura del volume, gestione segreti DPAPI, backup/ripristino con chiavi recuperabili, retention e cancellazione metadati/queue/WAL/backup, continuità e responsabilità di assistenza. Applicare solo modifiche indispensabili. Nessun periodo di retention inventato, nessuna cancellazione in assenza di policy.
4. Installazione privata: artefatto della revisione approvata, separazione da TOP, backup precedente, avvio con PO_ENABLE_SALES=NO, verifica servizio HTTPS e blocco commerciale, configurazione provider effettiva e webhook. Non pubblicare backend o database nel sito statico. Verificare la funzione di recesso e le procedure di supporto. Per eventi/pagamenti ambigui e email usare il triage P09 e provider-review in sola lettura; risoluzione finanziaria attraverso Paddle e operatore autorizzato.
5. Autorizzazione esplicita al collaudo commerciale controllato e al rilascio. Solo dopo le verifiche di cui sopra, predisporre modalità sicura di collaudo reale, verificare pagamento, consegna, recesso/rimborso e riconciliazione senza impattare utenti ignari. Non aprire le vendite pubbliche per ottenere una prova. Rilasciare soltanto con evidenze positive e approvazioni registrate.
## Metodo
Una revisione per blocco, un commit cumulativo, un collaudo funzionale cumulativo quando cambia codice. Le sole correzioni documentali non richiedono ripetizione del collaudo funzionale. Controllare autonomamente l'esito CI; nessun PASS su prove non eseguite. Conservare separatamente lo stato del codice, la configurazione reale del server e l'autorizzazione commerciale. Questo documento non è una dichiarazione di conformità né un via libera alle vendite.
