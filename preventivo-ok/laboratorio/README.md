# PREVENTIVO OK — P02/P03/P04
Ramo di sviluppo, non pubblicare. Repository pubblico anche sui rami: niente documenti reali o segreti.
P02: interfaccia browser responsive, sessione volatile, CSP restrittiva, nessun form di rete; solo localhost.
P03: PDF.js e OCR italiano Tesseract con asset locali. PDF digitali, scansioni e immagini, opzione OCR forzato per PDF misti. Trascrizione modificabile, non ancora estrazione strutturata di voci. Verifica manuale obbligatoria; immagini enormi possono consumare memoria durante decodifica. Verificare timeout, PDF misti, scansioni e altri browser prima del rilascio.
P04: registro Sicilia, ricerca per codice esatto, centesimi e provenienza per riga. XLS ufficiale individuato ma download non riuscito. Nessuna voce ufficiale caricata. Importatore candidato con mappatura esplicita; ispezionare tutte le schede, gestire sottovoci, celle unite, rettifiche e diritti di riuso prima di approvare. Confronti bloccati se catalogo vuoto, non approvato o scaduto.
Avvio Node 22: npm install; npm test; npm run serve. Prima del rilascio congelare lockfile, audit dipendenze, licenze e manifest asset. Nessuna vendita, pubblicazione o modifica TOP.
Import: python -m pip install -r tools/requirements.txt; python tools/import_xls.py prezzario_2024.xls --inspect; poi --sheet, --start, --end, --code, --description, --unit, --price, --output candidate-sicilia.json (indici da 1). Non committare file utente.
Fonte: https://www.regione.sicilia.it/istituzioni/regione/strutture-regionali/assessorato-infrastrutture-mobilita/dipartimento-regionale-tecnico/commissione-regionale-prezziario/prezziario-unico-regionale-per-lavori-pubblici/prezziario-vigente
XLS: https://www.regione.sicilia.it/system/files/2026-09/prezzario_2024.xls

Revisione: test browser distingue errore di lettura da timeout e riporta diagnostica console; prova digitale PDF con lunghezza stream corretta. L'analisi XLS riutilizza la copia ufficiale acquisita con hash verificato, senza ripetere download dalla Regione. Le esclusioni vengono campionate nel log; non approvare il catalogo prima della riconciliazione.
