# P06 — registro rischi e checklist di rilascio
Stato 7 dicembre 2026: vendite bloccate, nessun dato cliente da usare. Documento interno, non prova di conformità.
| Controllo | Stato / azione |
|---|---|
| HTTPS, Paddle, Brevo, DPAPI, Edge | Verifiche di avvio riferite dall'operatore; non equivalgono a audit |
| Webhook autentico | Simulazione firmata ricevuta sul LIVE; mantenere destinazione disabilitata fino al rilascio, ripristinare tipo piattaforma |
| Separazione TOP | Chiavi e processo distinti; tunnel condiviso, rischio di indisponibilità comune; filtro notifiche estranee e riconciliazione da implementare |
| Sessioni / OTP | HMAC e limiti in memoria; persistenti/distribuiti e IP attendibile da progettare; proxy loopback rende i limiti IP attuali condivisi |
| Consenso e condizioni | Bozze preparate; versione finale, accettazione registrata server-side, conferma durevole e flusso recesso da implementare |
| PDF | AES-GCM, purge e secure_delete SQLite; non è cancellazione forense; backup/WAL e retention da validare |
| Metadati | Identificativi pseudonimizzati e storico; retention per stato e finalità, cancellazione su richiesta e accesso da implementare |
| Windows | Verificare ACL cartella privata, cifratura disco, aggiornamenti, segreti non in log, accesso minimo |
| Browser | Edge aggiornato, dipendenza Playwright da aggiornare/auditare, vincoli rete e isolamento renderer |
| Disponibilità | Avvio e ripristino automatici rinviati per scelta utente; PC spento = servizio non raggiungibile; prima delle vendite definire continuità, backup e gestione pagamento interrotto |
| Privacy fornitori | Verificare DPA, ruoli, trasferimenti e retention effettivi; Paddle, Brevo, Cloudflare, hosting |
| Diritti / incidenti | Procedura accesso, rettifica, cancellazione, reclami; registro violazioni, valutazione notifica Garante entro 72 ore ove dovuta e comunicazione interessati ove prevista |
| Fiscalità e consumatori | Identità legale, P.IVA, classificazione, garanzie, recesso e rimborsi approvati da professionista; condizioni Paddle aggiornate da verificare |
| Prezzari | Nessun catalogo approvato; verificare fonti, licenze, vigenza, copertura |
| Collaudo finale | Pagamento e consegna end-to-end non verificati con denaro reale; nessun addebito finché non autorizzato |
 
Registro dei trattamenti: identificare titolare, finalità, interessati (clienti e possibili terzi), categorie, destinatari, trasferimenti, retention e misure. Valutare DPIA e bilanciamento del legittimo interesse. Referenti, procedure e riferimenti approvazione devono essere documentati. Il gate release-policy.json richiede ora anche evidenze relative a privacy, condizioni, recesso, fornitori, retention, accettazione, riconciliazione e recupero consegna; non riempire con valori fittizi.
Fonti: https://eur-lex.europa.eu/eli/reg/2016/679/oj/?locale=it ; https://www.normattiva.it/eli/id/2005/10/08/005G0232/ORIGINAL (consultare versione vigente) ; https://www.paddle.com/legal/buyer-terms ; https://www.paddle.com/legal/refund-policy ; https://www.paddle.com/legal/terms .

## Verifica recesso dicembre 2026
Art. 54-bis applicabile dal 19/06/2026: accesso al portale Paddle aggiunto in sviluppo; verificare disponibilità effettiva del pulsante, conferma su supporto durevole con data/ora/contenuto, assenza di rinuncia automatica e coerenza con la politica di tutela proposta. La verifica documentale non è approvazione giuridica o collaudo del portale. Mantenere gate chiuso.

## Aggiornamento di chiusura tecnica — 8 dicembre 2026
Questa sezione prevale sui precedenti stati di implementazione, non sulle riserve di conformità. P06B accettazione versionata e registrata; P06C recupero consegna e filtro eventi estranei; P06D coda durevole e conferma contrattuale; P06E conferma cifrata delle richieste, presa in carico e audit locale; P09 triage privato e consultazione Paddle/Brevo in sola lettura: implementati sul ramo di sviluppo. Le verifiche P06 e P08 sul commit e9a8821844c85fce6f0782ebf9ecb3918fa78571 sono PASS con provider simulati (run 48047027144 e 48047027209). Non sono prove di funzionamento su server reale. P09 precedente run 48045392081 PASS. Il registro amministrativo non consente mutazioni finanziarie né la risoluzione automatica degli orfani. L'identificativo Brevo è conservato cifrato per consultazione eventi; aggiungerlo all'inventario retention e backup. Non classificare la conferma API come consegna effettiva. Sessioni/limiti persistenti, ACL, separazione processi, isolamento renderer, audit dipendenze, backup/ripristino, continuità, retention e test provider reali restano da valutare/completare prima del rilascio. Manifest approvato vuoto, policy sales_allowed=false. Vedere CHIUSURA-RELEASE.md per lo stato unico aggiornato. Nessuna approvazione umana sostituita da un PASS tecnico.
