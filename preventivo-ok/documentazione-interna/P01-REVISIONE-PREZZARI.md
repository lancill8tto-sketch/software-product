# P01 — revisione licenze e priorità dei prezzari
8 dicembre 2026. Evidenza istruttoria, non approvazione commerciale. Fonte inventario: catalog-status.json, controllo 2026-12-07T20:02:15.908665+00:00. Nessun catalogo promosso.

| Territorio | Acquisizione registrata | Azione |
|---|---|---|
| Abruzzo | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Basilicata | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Provincia autonoma di Bolzano | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Calabria | partial_or_historical | Completare fonte e verificare vigenza prima della normalizzazione. |
| Campania | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Emilia-Romagna | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Friuli-Venezia Giulia | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Lazio | partial_or_historical | Completare fonte e verificare vigenza prima della normalizzazione. |
| Liguria | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Lombardia | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Marche | partial_or_historical | Completare fonte e verificare vigenza prima della normalizzazione. |
| Molise | partial_or_historical | Completare fonte e verificare vigenza prima della normalizzazione. |
| Piemonte | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Puglia | institutional_candidate | CC BY 4.0 dataset e risorsa XLSX; stessa resource ID del file fissato. Verificare hash e qualità, attribuzione, vigenza al lancio. |
| Sardegna | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Sicilia | institutional_candidate | Pagina regionale conferma proroga fino al 31/12/2026; acquisire rettifiche (capitolo 24), licenza e nuova vigenza al lancio. |
| Toscana | institutional_candidate | CSV Arezzo: metadato nessuna licenza indicata; verificare licenza a livello dataset/condizioni del portale e tutte le province; non inferire autorizzazione dal download. |
| Provincia autonoma di Trento | alternative_candidate | Cercare fonte ufficiale; se alternativa verificare identità, licenza e avviso prima del pagamento. |
| Umbria | institutional_candidate | CC BY 4.0 sulle tre risorse aggiornate 23/10/2026; verificare equivalenza SHA-256 con file regionali fissati, in particolare costi sicurezza aggiornati. |
| Valle d'Aosta | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |
| Veneto | institutional_candidate | Verificare licenza risorsa, completezza, edizione e rettifiche; normalizzare se non già fatto. |

## Evidenze consultate il 8/12/2026
- Puglia: https://dati.puglia.it/v2/dataset/prezzario-regione-puglia-2026 ; risorsa https://dati.puglia.it/v2/dataset/prezzario-regione-puglia-2026/risorsa/c2be576c-3330-43fe-9275-2c0348e89f63 ; metadato CC BY 4.0, editore Sezione Opere Pubbliche e Infrastrutture, XLSX aggiornato DGR 774 16/06/2026. La descrizione del dataset contiene un riferimento testuale al 2025, mentre titolo e risorsa indicano 2026: verificare atto e contenuto.
- Umbria: https://dati.regione.umbria.it/dataset/prezzario-regionale-2025 ; risorse aggiornate CC BY 4.0 del 23/10/2026: https://dati.regione.umbria.it/dataset/prezzario-regionale-2025/resource/16f0cf31-11c2-41c5-ab37-efee885b6560 ; https://dati.regione.umbria.it/dataset/prezzario-regionale-2025/resource/153d89ea-71fc-4784-bf52-417bb1eb1a11 ; https://dati.regione.umbria.it/dataset/prezzario-regionale-2025/resource/7e03f4ca-dd12-40cd-8e3b-7a2627e268c5 . Non presumere identità binaria con le risorse precedentemente scaricate. DGR 190 04/03/2026, vigente dal 18/03/2026 secondo Regione.
- Toscana: https://www.dati.toscana.it/dataset/prezzario-lavori-2026/resource/949940df-50d1-4ca1-847a-62dcda879fb5?inner_span=True ; nessuna licenza indicata sul CSV Arezzo. Nessuna conclusione sulla licenza complessiva senza ulteriori evidenze.
- Sicilia: https://www.regione.sicilia.it/istituzioni/regione/strutture-regionali/assessorato-infrastrutture-mobilita/dipartimento-regionale-tecnico/commissione-regionale-prezziario/prezziario-unico-regionale-per-lavori-pubblici/prezziario-vigente ; D.A. 3/Gab 06/03/2026, proroga al 31/12/2026; aggiornamento capitolo 24 elencato nella pagina.
- Licenza: https://creativecommons.org/licenses/by/4.0/ ; riuso e adattamento anche commerciale nei limiti dei diritti concessi. Indicare ente, fonte, licenza, modifiche, eventuali avvisi e non suggerire patrocinio. Non applicare restrizioni ulteriori ai dati licenziati.

## Prossimo blocco
Puglia e Umbria prioritari: associare i file esatti alle evidenze di licenza, confrontare hash, verificare copertura e campione rispetto alla fonte, produrre attributi e riferimenti per approvazione. Toscana: licenza da chiarire. Sicilia: rettifiche e vigenza. Estendere lo stesso criterio alle altre regioni. Il pagamento remunera il rapporto, non l'accesso esclusivo alla fonte. Il manifest rimane vuoto e il gate chiuso; nessun PASS inventato, nessuna nuova esecuzione dei collaudi per la sola documentazione.
