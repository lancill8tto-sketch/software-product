# Release gate — PREVENTIVO OK
Stato: NO-GO commerciale. Non distribuire il motore come file offline; il precedente prototipo è solo sviluppo, non collegato al sito. Un motore JavaScript consegnato al browser resta tecnicamente ispezionabile: non promettere protezione assoluta contro copie.

## Flusso tecnico vincolante
1. Checkout ospitato dal provider: prezzo finale, termini versionati, dichiarazioni di recesso separate, conferma durevole. Nessun dato del preventivo.
2. Backend verifica webhook autenticato, idempotenza, autorizzazioni e disponibilità del credito. Accetta solo payload minimali in allowlist, senza email/report/documenti e senza log del corpo. Nessun segreto client.
3. Browser online, modulo analisi isolato con CSP e connect-src none, niente telemetria/storage persistente. Dataset pubblici/versionati caricati prima dell'analisi. PDF/OCR locale in isolamento con limiti di risorse. Non inviare dati a AI remota.
4. Report minimizzato e anteprima; indirizzo email confermato. Nessun documento originale, nessun nome/recapito/IBAN/CF dell'impresa o del cliente nel report per default. Canale esterno di consegna da validare: autorizzazione temporanea, limitata a invio singolo, provider con protezioni antiabuso, accordi privacy e nessun tracking. Se non esiste un meccanismo sicuro che non passi dal backend, bloccare il rilascio, non incorporare una chiave Brevo/Stripe nel frontend. Ricevuta contrattuale distinta dal report.
5. Credito prenotato all'avvio, finalizzato dopo esito positivo previsto dal contratto; rilascio in caso di guasto. Stato tecnico e ID transazione, non contenuti. Gestione idempotente di retry, concorrenza, timeout e reclami. Nessun risultato dichiarato inviato sulla sola base di una richiesta HTTP.
6. Prezziari: verifica settimanale delle fonti ufficiali; mantenere snapshot firmato/verificato con regione, fonte, licenza, validità, hash e data controllo. Aggiornamento atomico dopo validazione, rollback; blocco del confronto per fonte scaduta/non verificata.
7. Cancellazione logica sessione e azzeramento UI. Nessun recupero remoto dei preventivi.

## Gate obbligatori prima del lancio
- [ ] P.IVA e identità legale, inquadramento fiscale, venditore effettivo e trattamento fiscale. Prezzi commerciali approvati: CHECK 4,99 EUR / 1 preventivo; COMPARE 11,90 EUR / fino a 3 preventivi.
- [ ] Revisione legale dei testi e pubblicazione informativa effettiva.
- [ ] Contratti/ruoli fornitori, retention, trasferimenti, valutazione GDPR e DPIA.
- [ ] Cookie/log/network audit, nessuna fuga di dati in traffico, errori, URL o email.
- [ ] Checkout, recesso online, conferma durevole e rimedi di conformità.
- [ ] Pagamento verificato lato server, crediti monouso, retry e rimborsi.
- [ ] OCR/PDF locale e test con documenti malevoli e limiti di memoria.
- [ ] Prezziario licenziato, mapping validato e aggiornamenti settimanali.
- [ ] Invio email senza backend MYTICS, niente chiavi nel client, collaudo consegna.
- [ ] Test E2E Windows e browser mobile, revisione finale.
Fino a tutti i gate approvati: nessun checkout, nessun upload, nessun invio.

Catalogo approvato: dev/product-catalog.mjs. Verificare identità di prodotto, prezzo, valuta e limite documenti anche nei webhook del provider; i test usano configurazioni simulate. Nessuna attivazione live.
