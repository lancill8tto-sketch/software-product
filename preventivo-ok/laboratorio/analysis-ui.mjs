import {checkQuote,compareLine,italianVat,fmt} from "./analysis.mjs";
const $=id=>document.getElementById(id);
let catalog=null;
function invalidate(){$("quoteConfirm").checked=false;$("analysisResult").textContent="Dati da confermare."}
function addLine(){
 if($("quoteLines").children.length>=200)return;
 const wrap=document.createElement("fieldset");wrap.className="quote-line";
 const title=document.createElement("legend");title.textContent="Voce di preventivo";wrap.append(title);
 for(const [key,label,placeholder] of [["description","Descrizione","Lavorazione"],["code","Codice prezzario (facoltativo)",""],["unit","Unità di misura","m²"],["quantity","Quantità","1"],["unitPrice","Prezzo unitario senza IVA","100,00"],["declaredNet","Importo netto dichiarato (facoltativo)","100,00"],["vatRate","Aliquota IVA indicata (%)","22"]]){
  const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");i.dataset.field=key;i.placeholder=placeholder;i.autocomplete="off";if(["quantity","unitPrice","declaredNet","vatRate"].includes(key))i.inputMode="decimal";l.append(i);wrap.append(l);
 }
 const l=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.dataset.field="confirmMatch";l.append(c,document.createTextNode(" Ho verificato la corrispondenza completa con la voce ufficiale (descrizione, inclusioni, unità, condizioni)."));wrap.append(l);
 const b=document.createElement("button");b.type="button";b.textContent="Rimuovi voce";b.onclick=()=>{wrap.remove();invalidate()};wrap.append(b);$("quoteLines").append(wrap);invalidate();
}
function reset(){
 $("quoteLines").replaceChildren();$("supplierVat").value="";$("declaredTotal").value="";$("territory").value="";$("vatStatus").textContent="";addLine();
}
function readLines(){return [...$("quoteLines").children].map(el=>Object.fromEntries([...el.querySelectorAll("[data-field]")].map(x=>[x.dataset.field,x.type==="checkbox"?x.checked:x.value])))}
export function initAnalysis(){
 $("addQuoteLine").onclick=addLine;
 $("quoteLines").addEventListener("input",invalidate);
 for(const k of ["declaredTotal","territory"])$(k).addEventListener("input",invalidate);
 $("supplierVat").addEventListener("input",()=>{$("vatStatus").textContent=""});
 $("checkVat").onclick=()=>{$("vatStatus").textContent=italianVat($("supplierVat").value).message};
 $("analyse").onclick=()=>{
  const result=$("analysisResult");if(!$("quoteConfirm").checked){result.textContent="Conferma prima le voci trascritte.";return}
  try{
   const lines=readLines();if(lines.some(l=>!l.description.trim()))throw Error("Inserisci una descrizione per ogni voce.");
   const q=checkQuote(lines,$("declaredTotal").value),out=["Metodo: quantità × prezzo unitario, arrotondamento per riga; IVA per imponibile raggruppato per aliquota. Non valuta agevolazioni, regimi fiscali, sconti o ritenute non inseriti.",""];
   for(let i=0;i<lines.length;i++){
    const l=lines[i],c=q.lines[i];out.push("Voce "+(i+1)+" — "+l.description,"Netto calcolato: "+fmt(c.net)+(c.delta===null?" · importo dichiarato mancante":" · differenza dichiarato-calcolato: "+fmt(c.delta)));
    const ref=compareLine(l,catalog,$("territory").value);
    out.push(ref.status==="compared"?"Riferimento "+ref.code+" · "+fmt(ref.reference)+" · differenza unitaria "+fmt(ref.delta)+" · scostamento "+(Number(ref.percent)/100).toFixed(2)+"% · fonte "+ref.source+" · "+ref.sheet+" riga "+ref.row+" · "+ref.description:"Confronto: "+ref.reason);
   }
   out.push("","Imponibile: "+fmt(q.net),"IVA calcolata: "+fmt(q.vat),"Totale: "+fmt(q.total),q.totalDelta===null?"Totale dichiarato non inserito":"Differenza totale dichiarato-calcolato: "+fmt(q.totalDelta),"Il confronto non dimostra irregolarità, frodi o congruità legale. Le aliquote indicate non sono validate fiscalmente.");
   result.textContent=out.join("\n");
  }catch(e){result.textContent="Analisi non completata: "+e.message}
 };
 $("clear").addEventListener("click",reset);
 $("file").addEventListener("change",reset);
 $("output").addEventListener("input",invalidate);
 reset();
 fetch("./data/sicilia.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(c=>{catalog=c}).catch(()=>{catalog=null});
}
