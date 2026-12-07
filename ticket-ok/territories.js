"use strict";
const ticketTerritories=Object.freeze([
  {
    "territory": "Abruzzo",
    "url": "https://sanita.regione.abruzzo.it/canale-assistenza-territoriale/cup",
    "act": "Portale sanitario regionale — CUP e piano regionale",
    "note": "In caso di prenotazione fuori garanzia il portale descrive la presa in carico da parte della ASL, con ricerca di disponibilità alternative.",
    "channel": "Presa in carico ASL",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Basilicata",
    "url": "https://amministrazionetrasparente.regione.basilicata.it/at/liste-di-attesa/",
    "act": "PRGLA e indirizzi strategici per la specialistica",
    "note": "Consultare gli indirizzi regionali e il percorso della specifica azienda sanitaria; procedura individuale ancora da verificare.",
    "channel": "Azienda sanitaria competente",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Calabria",
    "url": "https://www.regione.calabria.it/provvedimenti-della-regione/?filter_active=true&filter_department=dipartimento-salute-e-servizi-sanitari&filter_tematic=&filter_type=DCA&pr=&sort_order=0",
    "act": "DCA n. 42 — Piano regionale 2025–2027",
    "note": "Il registro regionale identifica il piano 2025–2027; occorre verificare testo, decorrenza e aggiornamenti prima di applicare regole individuali.",
    "channel": "Azienda sanitaria competente",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Campania",
    "url": "https://archivioportale.regione.campania.it/regione/it/amministrazione-trasparente-fy2n/servizi-erogati/liste-di-attesa-qgfo?page=1",
    "act": "DCA 52/2019 e 23/2020 — archivio regionale",
    "note": "Il portale storico descrive percorsi aziendali di tutela; la disciplina attuale e il referente locale devono essere confermati.",
    "channel": "Referente aziendale liste di attesa",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Emilia-Romagna",
    "url": "https://salute.regione.emilia-romagna.it/cure-primarie/visite-ed-esami/il-piano-della-regione-per-ridurre-i-tempi-di-attesa",
    "act": "DGR 603/2019 — piano regionale",
    "note": "La pagina istituzionale illustra il piano per la specialistica; verificare il recepimento del nuovo PNGLA e le modalità aziendali.",
    "channel": "CUP / azienda sanitaria",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Friuli Venezia Giulia",
    "url": "https://www.regione.fvg.it/rafvg/cms/RAFVG/salute-sociale/liste-di-attesa/",
    "act": "DGR 1815/2019 — piano regionale",
    "note": "Il portale regionale pubblica il piano e le modalità di accesso; i percorsi operativi dipendono dall'azienda sanitaria.",
    "channel": "Azienda sanitaria competente",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Lazio",
    "url": "https://salutelazio.it/it/servizi/pass-di-garanzia",
    "act": "Percorso di garanzia informatizzato — Salute Lazio",
    "note": "Il Pass di garanzia pubblicato riguarda prescrizioni B e D di specialistica ambulatoriale, in assenza di disponibilità nell'ambito di garanzia. Richiesta attraverso CUP, ReCUP o portale; attivazione nei termini comunicati.",
    "channel": "CUP / ReCUP / Pass di garanzia",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": [
      "B",
      "D"
    ],
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Liguria",
    "url": "https://www.regione.liguria.it/homepage-salute/cosa-cerchi/liste-attesa.html",
    "act": "Decreti 1683/2025 e 3257/2026 — percorsi di tutela",
    "note": "Il percorso è organizzato per aree vaste e prestazioni individuate. Verificare che la prestazione sia inclusa nell'elenco pubblicato.",
    "channel": "Canale di prenotazione / percorso di tutela",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": "https://www.regione.liguria.it/homepage-salute/cosa-cerchi/liste-attesa/elenco-prestazioni-percorso-di-tutela.html",
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Lombardia",
    "url": "https://www.regione.lombardia.it/sanita/prenotazioni-e-tempi-d-attesa/tempi-attesa-pretazioni-sanitarie",
    "act": "Guida regionale ai tempi di attesa e percorso di tutela",
    "note": "Per un primo accesso fuori dai tempi indicati la pagina rimanda al RUA/URP della struttura e al CUP aziendale. Il rifiuto di alternative può incidere sulla garanzia.",
    "channel": "RUA / URP della struttura",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Marche",
    "url": "https://www.regione.marche.it/ars/Settori/Territorio-e-Integrazione-sociosanitaria/Tempi-di-attesa-prestazioni-specialistiche",
    "act": "DGR 1099/2026 — indirizzi operativi regionali",
    "note": "Liste di presa in carico per le richieste ambulatoriali senza disponibilità nella provincia di residenza; verificare AST, prestazione e condizioni.",
    "channel": "CUP regionale / AST di riferimento",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Molise",
    "url": "https://www.regione.molise.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/18220",
    "act": "Liste di attesa e percorso di tutela",
    "note": "Il portale regionale pubblica il percorso alternativo per la specialistica e i riferimenti CUP ASReM; verificare condizioni e aggiornamenti.",
    "channel": "CUP / ASReM",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Piemonte",
    "url": "https://www.regione.piemonte.it/web/temi/sanita/accesso-ai-servizi-sanitari/normativa-per-gestione-dei-tempi-attesa-delle-prestazioni-specialistiche-ambulatoriali",
    "act": "Normativa regionale per la specialistica ambulatoriale",
    "note": "Consultare la normativa e la procedura della propria ASL. Non trasferire i requisiti o gli indirizzi di una singola ASL alle altre.",
    "channel": "ASL di riferimento",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Puglia",
    "url": "https://protezionecivile.regione.puglia.it/web/press-regione/-/giunta-regionale-approva-delibera-per-avvio-piani-abbattimento-liste-d-attesa-fase-2?redirect=%2Fweb%2Fguest",
    "act": "Piano sperimentale 2026 — Fase 2",
    "note": "Le disposizioni annunciate prevedono preliste e tempi di ricontatto distinti per priorità B, D e P fino al 31 dicembre 2026. Non sono termini di erogazione; acquisire la delibera e gli aggiornamenti.",
    "channel": "Azienda sanitaria / lista di tutela",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": [
      "B",
      "D",
      "P"
    ],
    "extra": null,
    "validUntil": "2026-12-31",
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Sardegna",
    "url": "https://www.regione.sardegna.it/notizie/sanita-liste-d-attesa-la-giunta-approva-gli-indirizzi-per-il-nuovo-piano-r",
    "act": "Indirizzi per il piano regionale 2026–2028",
    "note": "La Giunta ha annunciato gli indirizzi per il nuovo piano. L'atto attuativo e la procedura della singola ASL restano da verificare.",
    "channel": "ASL competente",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Sicilia",
    "url": "https://www.asppalermo.org/liste-di-attesa-d-a-n-212-del-28-febbraio-2024/",
    "act": "D.A. 212/2024 — pubblicazione ASP Palermo",
    "note": "L'ASP Palermo pubblica il proprio percorso e il modulo. Non utilizzare la procedura di Palermo per altre ASP senza verifica.",
    "channel": "ASP competente; Palermo come esempio locale",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": "https://www.asppalermo.org/documento_pubblico/modulo-di-richiesta-di-accesso-al-percorso-di-tutela/",
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Toscana",
    "url": "https://www.regione.toscana.it/-/tempi-di-attesa-e-percorsi-di-tutela",
    "act": "Tempi di attesa e percorsi di tutela — guida regionale",
    "note": "Per il primo accesso fuori termine la pagina descrive una presa in carico aziendale; con prenotazione e tutela non attivabile, indica il 116117 come canale di garanzia, non di prenotazione.",
    "channel": "Azienda sanitaria / 116117 alle condizioni indicate",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Umbria",
    "url": "https://www.regione.umbria.it/salute/liste-di-attesa",
    "act": "Piano regionale e tabelle RAO",
    "note": "Il CUP prende in carico le richieste quando le prime disponibilità non rispettano i riferimenti regionali; il cittadino viene ricontattato.",
    "channel": "CUP regionale",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Valle d’Aosta",
    "url": "https://www.regione.vda.it/sanita/assistenza_sanitaria/regione/tempi_attesa/default_i.asp",
    "act": "Tempi di attesa — DGR 853/2026 e documentazione regionale",
    "note": "Il portale indica percorsi di tutela mediante strutture convenzionate, con modulistica preventiva predisposta dall'USL; non presumere un rimborso automatico.",
    "channel": "Azienda USL",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": "https://www.ausl.vda.it/tempi-d-attesa/tempi-di-attesa",
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Veneto",
    "url": "https://salute.regione.veneto.it/organizzazione-sssr/attivit%C3%A0--del-servizio-socio-sanitario-veneto/assistenza-distrettuale/visite-ed-esami-ambulatoriali/tempi-di-attesa/guida-ai-tempi-di-attesa",
    "act": "Guida regionale — percorsi di tutela e ambiti di garanzia",
    "note": "Per il primo accesso la guida descrive prelista e ricontatto. La rinuncia volontaria a un'offerta nei tempi e nell'ambito di garanzia può far decadere la garanzia.",
    "channel": "Azienda sanitaria / CUP",
    "categories": [
      "first",
      "diagnostic"
    ],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Provincia autonoma di Bolzano",
    "url": "https://www.asdaa.it/it/termini-e-significati-a-tema-liste-di-attesa",
    "act": "Azienda sanitaria Alto Adige — definizioni e tutela",
    "note": "La guida aziendale distingue primo accesso e accessi successivi e descrive la ricerca di soluzioni alternative. Verificare regole provinciali e prestazione.",
    "channel": "Azienda sanitaria Alto Adige",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  },
  {
    "territory": "Provincia autonoma di Trento",
    "url": "https://asuit.tn.it/amministrazione-trasparente/liste-di-attesa",
    "act": "ASUIT Trento — documentazione e tempi di attesa",
    "note": "L'indice istituzionale segnala priorità RAO provinciali e piani aziendali. Pagina non integralmente accessibile durante il controllo: nessun limite provinciale automatizzato.",
    "channel": "ASUIT Trento / CUP",
    "categories": [],
    "priorities": null,
    "extra": null,
    "validUntil": null,
    "checked": "2026-12-07",
    "status": "source_indexed_pending_legal_validation",
    "commercialAllowed": false
  }
].map(Object.freeze));
function ticketTerritoryInfo(input){const t=ticketTerritories.find(r=>r.territory===input.region);if(!t)return null;const isApplicable=t.categories.includes(input.category)&&(!t.priorities||t.priorities.includes(input.priority));const caseDate=input.booking||input.listing||input.request||"";const expired=!!t.validUntil&&(!caseDate||caseDate>t.validUntil||new Date().toISOString().slice(0,10)>t.validUntil);return {...t,routeStatus:expired?"Riferimento temporaneo scaduto o data non verificabile: consultare gli aggiornamenti.":isApplicable?"Percorso da verificare per la prestazione e l’azienda selezionate.":"Percorso specifico non convalidato per questa categoria o priorità.",commercialAllowed:false};}
