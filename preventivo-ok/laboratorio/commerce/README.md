# P11–P12: contratto di flusso commerciale, non attivo

**Non è una integrazione Paddle funzionante.** Modello offline di transizioni e test sintetici. Nessuna chiamata a Paddle, Brevo, API reali, nessuna email, nessun checkout, nessun dato personale. Il server di laboratorio non espone questa cartella.

## Decisioni provvisorie
- Una sola analisi, pagamento una tantum, EUR. Prezzo e ID prodotto/prezzo Paddle non definiti.
- Non proporre acquisto prima che una verifica completa sia possibile: tutte le voci confrontabili, catalogo vigente approvato, conferma delle voci, destinatario verificato. Politica prudenziale da confermare; evita incassi per report incompleti.
- Originale e OCR restano sul dispositivo. Prima di introdurre un servizio commerciale, definire il sottoinsieme strettamente necessario delle voci strutturate, informativa e trattamento. Il report facsimile attuale è stampabile nel browser e non è un contenuto commerciale protetto.
- Flusso futuro: server privato valida input e catalogo, genera esito/rapporto, conserva riferimento opaco all'ordine, verifica contatto, crea transazione; Paddle riceve soltanto dati necessari alla vendita, non il documento o dettagli dei lavori. Il server verifica firma webhook sul corpo grezzo e stato transazione tramite API ufficiale, idempotenza e binding; niente sblocco basato su callback client. Prezzo e importo lordo dovranno essere risolti lato server in base alla configurazione fiscale effettiva del checkout; non fidarsi dell'importo del browser.
- Consegna prevista via link autenticato a durata limitata inviato all'indirizzo verificato, senza allegato in chiaro; modello di token monouso 15 min, durata provvisoria, da definire con riemissione sicura e accessibilità. Verifica contatto e invio reale non implementati.
- Revoca accesso su rimborso/chargeback; non cancella copie già scaricate. Pagamenti tardivi in riconciliazione, nessuna consegna automatica. Regole di rimborso/recesso e fiscalità da definire con professionista.

## Gate indispensabili prima di qualsiasi rilascio
1. P04: cataloghi approvati, copertura e diritti di riuso.
2. Fissare prezzo, IVA esposta, condizioni legali e P.IVA, informativa e tempi di conservazione.
3. Separare motore proprietario e backend in repository privato. Realizzare API con autenticazione, rate limiting, database con vincoli univoci su ordine/transazione/evento, transazioni atomiche e outbox di consegna; verifica indirizzo email, cifratura, scadenze, audit minimizzato, cancellazione e ripristino.
4. Adattatore Paddle sandbox: verifica firma, riconciliazione API, importi e prodotto, eventi ripetuti/concorrenza, rimborsi. Brevo sandbox o mock controllato, verifica consegna. Nessun uso delle chiavi live.
5. Test end-to-end con dati inventati, revisione sicurezza e legale, approvazione esplicita prima di live. Il modello non è un ledger durevole e non offre protezione lato client.

I test usano un importo arbitrario soltanto come fixture: non costituisce prezzo commerciale.

## P14 pre-payment source notice
Source policy requires current monitoring, explicit rights/scope/technical review, valid catalog rows and edition. Alternative_eligible requires a server-recorded acknowledgement bound to owner, report hash, catalog identity/hash, notice version and exact text, timestamp. Receipt expires after 30 minutes (laboratory policy). Official source removes notice. Model only: production adapter must derive catalog, report and receipt from durable server state, recheck at checkout creation, never accept browser assertions or direct client-supplied receipt. No real payment enabled.
