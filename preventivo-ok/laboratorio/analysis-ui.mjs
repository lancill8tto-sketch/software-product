import {reportModel,renderReport} from "./report.mjs";
import {sourcePolicy,sourceReport,ACK} from "./source-policy.mjs";
import {checkQuote,compareLine,italianVat,fmt} from "./analysis.mjs";
const $=id=>document.getElementById(id);
let catalog=null,printModel=null;
function currentSource(){return sourcePolicy(catalog,$("territory").value)}
function refreshSource(){const p=currentSource();$("sourceAck").checked=false;$("sourceAck").disabled=!p.requiresNotice;$("sourceNotice").hidden=!p.requiresNotice;$("sourceNoticeText").textContent=p.noticeText||"";$("sourceAckText").textContent=ACK;$("sourceStatus").textContent=!$("territory").value?"Seleziona il territorio.":p.tier==="official"?"Fonte ufficiale verificata e vigente.":p.tier==="alternative"?"Fonte alternativa ammessa: presa visione richiesta prima di qualsiasi acquisto.":p.reason;$("commercialCheckout").disabled=true;return p}
function clearReport(){printModel=null;$("printSheet").replaceChildren();$("printSheet").hidden=true;$("printReport").disabled=true;$("reportStatus").textContent="Esegui prima la verifica delle voci."}
function refreshReport(){if(printModel)renderReport($("printSheet"),printModel)}
function invalidate(){refreshSource();clearReport();$("quoteConfirm").checked=false;$("analysisResult").textContent="Dati da confermare."}
function addLine(values={}){
 if($("quoteLines").children.length>=200)return;
 const wrap=document.createElement("fieldset");wrap.className="quote-line";
 const title=document.createElement("legend");title.textContent="Voce di preventivo";wrap.append(title);
 for(const [key,label,placeholder] of [["description","Descrizione","Lavorazione"],["code","Codice prezzario (facoltativo)",""],["unit","Unità di misura","m²"],["quantity","Quantità","1"],["unitPrice","Prezzo unitario senza IVA","100,00"],["declaredNet","Importo netto dichiarato (facoltativo)","100,00"],["vatRate","Aliquota IVA indicata (%)","22"]]){
  const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");i.dataset.field=key;i.placeholder=placeholder;i.autocomplete="off";i.value=values[key]||"";if(["quantity","unitPrice","declaredNet","vatRate"].includes(key))i.inputMode="decimal";l.append(i);wrap.append(l);
 }
 const l=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.dataset.field="confirmMatch";l.append(c,document.createTextNode(" Ho verificato la corrispondenza completa con la voce del prezziario (descrizione, inclusioni, unità, condizioni)."));wrap.append(l);
 if(values.source){const p=document.createElement("p");p.textContent="Origine: "+values.source+(values.missing?.length?" · Campi da verificare: "+values.missing.join(", "):" · Conferma richiesta.");wrap.append(p)}
 const b=document.createElement("button");b.type="button";b.textContent="Rimuovi voce";b.onclick=()=>{wrap.remove();invalidate()};wrap.append(b);$("quoteLines").append(wrap);invalidate();
}
function reset(){
 $("quoteLines").replaceChildren();$("supplierVat").value="";$("declaredTotal").value="";$("territory").value="";$("vatStatus").textContent="";addLine();
}
function readLines(){return [...$("quoteLines").children].map(el=>Object.fromEntries([...el.querySelectorAll("[data-field]")].map(x=>[x.dataset.field,x.type==="checkbox"?x.checked:x.value])))}
export function initAnalysis(){
 $("addQuoteLine").onclick=()=>addLine();
 $("quoteLines").addEventListener("input",invalidate);
 for(const k of ["declaredTotal","territory"])$(k).addEventListener("input",invalidate);
 $("supplierVat").addEventListener("input",()=>{$("vatStatus").textContent="";clearReport()});
 $("checkVat").onclick=()=>{clearReport();$("vatStatus").textContent=italianVat($("supplierVat").value).message};
 $("sourceAck").addEventListener("change",clearReport);
 $("quoteConfirm").addEventListener("change",()=>{if(!$("quoteConfirm").checked)clearReport()});
 $("printReport").onclick=()=>{if(!printModel||!$("quoteConfirm").checked)return;refreshReport();window.print()};
 $("analyse").onclick=()=>{
  clearReport();const result=$("analysisResult");if(!$("quoteConfirm").checked){result.textContent="Conferma prima le voci trascritte.";return}
  try{
   const lines=readLines();if(lines.some(l=>!l.description.trim()))throw Error("Inserisci una descrizione per ogni voce.");
   const p=currentSource();if(p.requiresNotice&&!$("sourceAck").checked)throw Error("Leggi e accetta l’avviso sulla fonte alternativa.");
   const q=checkQuote(lines,$("declaredTotal").value),out=["Metodo: quantità × prezzo unitario, arrotondamento per riga; IVA per imponibile raggruppato per aliquota. Non valuta agevolazioni, regimi fiscali, sconti o ritenute non inseriti.",""];
   const comparisons=[];
   for(let i=0;i<lines.length;i++){
    const l=lines[i],c=q.lines[i];out.push("Voce "+(i+1)+" — "+l.description,"Netto calcolato: "+fmt(c.net)+(c.delta===null?" · importo dichiarato mancante":" · differenza dichiarato-calcolato: "+fmt(c.delta)));
    const ref=compareLine(l,catalog,$("territory").value);comparisons.push(ref);
    out.push(ref.status==="compared"?"Riferimento "+ref.code+" · "+fmt(ref.reference)+" · differenza unitaria "+fmt(ref.delta)+" · scostamento "+(Number(ref.percent)/100).toFixed(2)+"% · fonte "+ref.source+" · "+ref.sheet+" riga "+ref.row+" · "+ref.description:"Confronto: "+ref.reason);
   }
   out.push("","Imponibile: "+fmt(q.net),"IVA calcolata: "+fmt(q.vat),"Totale: "+fmt(q.total),q.totalDelta===null?"Totale dichiarato non inserito":"Differenza totale dichiarato-calcolato: "+fmt(q.totalDelta),"Il confronto non dimostra irregolarità, frodi o congruità legale. Le aliquote indicate non sono validate fiscalmente.");
   result.textContent=out.join("\n");
   printModel=reportModel({lines,checked:q,comparisons,territory:$("territory").value,sourceInfo:sourceReport(p,$("sourceAck").checked),vatStatus:$("vatStatus").textContent,createdAt:new Intl.DateTimeFormat("it-IT",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Rome"}).format(new Date())+" (Italia)"});refreshReport();$("printReport").disabled=false;$("reportStatus").textContent="Facsimile pronto. Il salvataggio PDF è una scelta dell’utente."
  }catch(e){result.textContent="Analisi non completata: "+e.message}
 };
 $("clear").addEventListener("click",reset);
 $("file").addEventListener("change",reset);
 $("read").addEventListener("click",reset);
 window.addEventListener("pagehide",reset);
 $("output").addEventListener("input",invalidate);
 reset();
 fetch("./data/sicilia.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(c=>{catalog=c;invalidate()}).catch(()=>{catalog=null;invalidate()});
 return candidate=>{reset();$("quoteLines").replaceChildren();for(const line of candidate.lines)addLine(line);$("supplierVat").value=candidate.metadata?.supplierVat||"";$("declaredTotal").value=candidate.metadata?.declaredTotal||"";invalidate()};
}
