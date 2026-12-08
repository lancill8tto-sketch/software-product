# PREVENTIVO OK — informativa sul trattamento dei dati
**BOZZA NON PUBBLICABILE — 7 dicembre 2026 — P06, versione 0.1.** Prima della pubblicazione compilare i dati identificativi, validare i tempi, i ruoli dei fornitori e la base giuridica. Vendite bloccate.

## 1. Titolare e contatti
Titolare per l'erogazione del servizio: [denominazione legale, titolare, sede, P.IVA e contatto effettivo da confermare dopo apertura attività]. MYTICS Solution è il nome commerciale. Usare il recapito aziendale esistente, previa conferma; non creare nuovi indirizzi. Eventuale DPO solo se nominato e necessario.

## 2. Oggetto e categorie di dati
PREVENTIVO OK è un servizio online per analizzare preventivi di lavori edili e impianti. Il file originale viene elaborato nel browser; non è trasmesso al server nel flusso previsto. Dopo conferma esplicita, il server riceve esclusivamente voci strutturate (descrizione, codice, unità, quantità, prezzo, IVA dichiarata, eventuale totale e partita IVA del fornitore), territorio e conferma delle corrispondenze. La descrizione libera può contenere dati personali: rimuovere nominativi, indirizzi, recapiti e dati non necessari prima dell'invio. Non inserire dati sanitari, categorie particolari o documenti di identità. Il controllo della partita IVA è formale, non una verifica dell'identità nei registri. Si trattano anche email, sessioni, identificativi pseudonimizzati, dati di ordine, esito di pagamento, presa visione delle fonti alternative e dati tecnici di sicurezza. Pseudonimizzazione non equivale ad anonimizzazione.

## 3. Finalità e basi giuridiche
- Analisi richiesta, verifica email, ordine e consegna: misure precontrattuali ed esecuzione contrattuale, art. 6(1)(b) GDPR, per i dati del cliente interessato.
- Adempimenti fiscali, contabili, diritti dei consumatori: obbligo legale, art. 6(1)(c), nella misura applicabile.
- Prevenzione abusi, sicurezza e difesa dei diritti: legittimo interesse, art. 6(1)(f), previa valutazione documentata e bilanciamento.
- Eventuali dati di terzi nelle voci: ridurre al minimo; verificare base giuridica, obblighi art. 14 e istruzioni per utenti professionali. Non assumere che il consenso del cliente copra i terzi.
Nessun marketing previsto in questa configurazione. Il consenso all'avvio immediato del servizio e la presa visione delle fonti sono distinti dalla base giuridica privacy.

## 4. Destinatari
Paddle gestisce il checkout come Merchant of Record; il rapporto contrattuale di acquisto e i trattamenti propri sono descritti nelle sue condizioni e informativa. Non trasmettiamo a Paddle le lavorazioni del preventivo: il riferimento dell'ordine è opaco. Brevo riceve l'indirizzo e il codice OTP per la consegna email. Cloudflare fornisce DNS, HTTPS e tunnel e può trattare dati di connessione e richieste. GitHub ospita codice/sito pubblico; non deve ricevere documenti, rapporti o segreti. Verificare accordi art. 28 e ruoli effettivi dei fornitori, inclusi subfornitori, prima di aprire.
Informative: https://www.paddle.com/legal/privacy ; https://www.brevo.com/legal/privacypolicy/ ; https://www.cloudflare.com/privacypolicy/ .

## 5. Trasferimenti
Verificare sedi di trattamento, accessi remoti, accordi, eventuali decisioni di adeguatezza o clausole contrattuali standard e misure supplementari. Non dichiarare che tutti i dati restano nell'UE senza evidenza. Indicare le garanzie e modalità per ottenerne copia nella versione finale.

## 6. Conservazione
Impostazioni tecniche attuali: OTP 10 minuti; analisi temporanea 30 minuti; sessione fino a 24 ore; PDF cifrato per un massimo previsto di 24 ore dalla creazione dell'ordine anche dopo il download, salvo revoca. Pulizia periodica quando il server è in esecuzione; un arresto del PC interrompe la pulizia fino al riavvio. I metadati degli ordini e gli eventi rimangono nel database: tempi, backup, log dei fornitori e procedure di cancellazione da approvare prima del lancio. Nessuna promessa di cancellazione forense. Conservare solo i dati necessari per obblighi, reclami e sicurezza; distinguere ordini abbandonati, pagati, rimborsati e controversie.

## 7. Sicurezza
HTTPS, chiavi separate protette localmente tramite DPAPI, cifratura autenticata AES-256-GCM dei PDF, verifica HMAC delle notifiche Paddle, accesso legato a sessione e destinatario, token di download temporaneo. Il database nel suo complesso non è cifrato dal modulo: verificare cifratura del volume, ACL Windows, backup, integrità, patch e accessi. Nessun sistema garantisce sicurezza assoluta.

## 8. Diritti e reclami
Accesso, rettifica, cancellazione, limitazione, portabilità e opposizione ove applicabili; revoca per trattamenti eventualmente basati sul consenso. Richieste al contatto del titolare da confermare; risposta nei termini dell'art. 12 GDPR. Reclamo al Garante per la protezione dei dati personali: https://www.garanteprivacy.it/ . Per i dati gestiti da Paddle secondo le sue finalità, anche i relativi canali.
## 9. Conferimento e decisioni
I dati necessari a eseguire il servizio sono richiesti per procedere; senza conferma, email e dati economici essenziali l'analisi o la consegna non saranno possibili. L'elaborazione fornisce indicatori orientativi; non certifica la congruità, non determina l'aliquota IVA dovuta e non produce decisioni giuridiche automatiche sull'interessato. Verificare art. 22 in sede di approvazione.
## 10. Cookie
Sessione tecnica HttpOnly/Secure/SameSite Strict e strumenti strettamente necessari; verificare effettivi cookie e tecnologie dei fornitori prima del rilascio. Nessun tracciamento pubblicitario previsto dal codice del servizio. Eventuali strumenti non necessari richiedono separata valutazione e, ove previsto, consenso preventivo.

Nota P06C: il PDF cifrato può essere recuperato dallo stesso cliente verificato entro 24 ore dalla creazione dell'ordine, salvo revoca e limiti tecnici. Il limite di cinque emissioni token è una proposta da approvare; non limita i rimedi inderogabili. Nessuna vendita attiva.

## Aggiornamento fattuale P06E/P09 — bozza 8 dicembre 2026
Il flusso di sviluppo prevede conferme contrattuali e di ricezione di richieste (recesso, rimborso, reclamo, consegna) inviate tramite Brevo. Il payload della conferma contenente destinatario e testo è cifrato nella coda; dopo accettazione API viene rimosso e il riferimento del messaggio resta cifrato per l'eventuale verifica di consegna. L'accettazione API non prova la consegna. In caso di esito incerto, il payload rimane in revisione senza reinvio automatico. I metadati comprendono riferimento pratica, categoria, data, stato, esito di invio, riferimento ordine, storico delle transizioni, motivazione codificata e identificativo dell'operatore. I dati dei provider possono essere consultati da un operatore autorizzato per assistenza e riconciliazione, senza esportazione pubblica. Periodi di conservazione, accessi, backup, cancellazione e ruolo effettivo dei fornitori devono ancora essere approvati; nessun periodo aggiuntivo viene dichiarato definitivo. Non pubblicabile prima della validazione e dell'allineamento al server installato.
