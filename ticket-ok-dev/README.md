# TICKET OK – consegna protetta, sviluppo non pubblicato

Questo ramo contiene un nucleo server di verifica email con OTP e un componente browser AES-256-GCM. Non contiene endpoint pubblici, credenziali, configurazioni di deployment o vendite attive. Il sito pubblico resta un facsimile con dati inventati.

## Collegamento futuro
- Montare il core su un servizio server-side con transazioni atomiche persistenti (adattatore Durable Object predisposto). Non esporre le funzioni di lookup o la scrittura del registro pagamenti al browser.
- Prima della produzione: verifica normativa e copertura territoriale server-side, account Paddle specificamente approvato, prezzo, webhook autenticati e riconciliazione acquisti/rimborsi. Associare ID transazione a sessione verificata, ID caso e prodotto TICKET_OK_SINGLE. Non inserire dati sanitari nei metadati commerciali.
- La verifica email usa OTP a otto cifre, scadenza dieci minuti, cinque tentativi, limiti di richiesta e sessione temporanea. Integrare protezione anti-abuso, CSRF, limiti per origine/IP e cancellazione programmata dei record. Il core non costituisce un endpoint pronto per produzione.
- Il browser deve assemblare PDF e DOCX in ZIP, cifrare localmente con AES-GCM e fornire la chiave di recupero all'utente separatamente. La chiave non deve essere inviata al server o al provider email. Il destinatario dovrà poter decifrare localmente il file; manca ancora l'interfaccia di recupero. Non consentire invio senza verifica del pagamento e della copertura.
- Brevo: adattatore server-side, invio generico e allegato cifrato, solo dopo valutazione contrattuale/privacy, impostazioni di conservazione e tracking, approvazione del provider e collaudo con dati sintetici. Nessuna email reale è stata inviata. Non confondere accettazione API con consegna alla casella. Stato incerto richiede riconciliazione manuale per evitare duplicati.
- Necessari analisi GDPR e valutazione dei rischi per dati relativi alla salute, condizioni di servizio, verifica legale di regole e fonti, revisione indipendente di sicurezza, collaudo browser e di integrazione end-to-end.
- Nessun piano regionale completo è convalidato. Il motore pubblico usa riferimenti nazionali orientativi e recapiti dell'ASP Palermo; non stabilisce diritti definitivi, non genera richieste operative da dati reali. Classi U (orari) e D chirurgica (mesi), prestazioni successive, eccezioni e altre categorie restano da approfondire. Nessun acquisto abilitato.

## Verifiche svolte
21 controlli del core email con provider, crittografia HMAC, pagamento e storage simulati; 7 verifiche del componente AES-GCM con Web Crypto Node. Nessuna verifica reale dei provider o collaudo completo del sistema.
