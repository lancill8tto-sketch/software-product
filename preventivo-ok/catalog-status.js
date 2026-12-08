import {scopedRecords} from "./demo/catalog-scopes.mjs";
(function(){"use strict";
const select=document.getElementById("po-territory"),status=document.getElementById("po-source-state"),date=document.getElementById("po-source-date"),warning=document.getElementById("po-source-warning"),ack=document.getElementById("po-source-ack"),summary=document.getElementById("po-source-summary");
if(!select||!status||!date||!warning||!ack||!summary)return;
let state=null;
function fresh(r){const checked=Date.parse(r?.checked_at||"");return Number.isFinite(checked)&&checked<=Date.now()&&Date.now()-checked<=14*86400000;}
function render(){ack.checked=false;ack.disabled=true;warning.hidden=true;
 const r=state?.territories.find(x=>x.id===select.value);if(!r){status.textContent="Seleziona un territorio per consultare lo stato.";return;}
 const allowed=fresh(r)&&r.valid_until&&r.valid_until>=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 if(allowed&&r.status==="official"){status.textContent="🟢 Fonte ufficiale verificata e vigente.";return;}
 if(allowed&&r.status==="alternative"){status.textContent="🟡 Fonte alternativa ammessa, non integralmente verificata.";warning.hidden=false;ack.disabled=false;return;}
 const labels={institutional_candidate:"File istituzionale candidato, validazione non conclusa.",alternative_candidate:"Copia alternativa individuata, validazione non conclusa.",partial_or_historical:"File parziale o vigenza da verificare.",missing:"File non disponibile."};
 status.textContent="🔴 Analisi comparativa non disponibile. "+(labels[r.acquisition]||"Fonte da verificare.")+(!fresh(r)?" Stato non aggiornato: nuovo controllo necessario.":"");
}
select.addEventListener("change",render);
select.addEventListener("change",()=>select.dispatchEvent(new CustomEvent("po-source-selected",{detail:state?.territories.find(x=>x.id===select.value)||null})));
function show(data){if(data?.schema!==1||!Array.isArray(data.territories)||data.territories.length!==21||new Set(data.territories.map(x=>x.id)).size!==21)throw Error("Invalid status");state={...data,territories:scopedRecords(data.territories)};select.replaceChildren(new Option("Seleziona territorio",""));for(const r of state.territories)select.append(new Option(r.name,r.id));select.disabled=false;date.textContent="Ultimo controllo registrato: "+new Intl.DateTimeFormat("it-IT",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Rome"}).format(new Date(data.checked_at))+" (Italia).";summary.textContent="Cataloghi ammessi: "+data.territories.filter(r=>fresh(r)&&["official","alternative"].includes(r.status)&&r.valid_until&&r.valid_until>=new Date().toISOString().slice(0,10)).length+" / 21. Servizio commerciale non attivo.";render();}
async function load(){try{const r=await fetch("./catalog-status.json",{cache:"no-store",credentials:"omit"});if(!r.ok)throw Error();show(await r.json());}catch{status.textContent="Stato momentaneamente non disponibile. Nessun acquisto attivo.";}}
load();
})();