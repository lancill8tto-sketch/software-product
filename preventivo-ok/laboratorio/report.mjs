// Report assembled from confirmed structured data; do not copy source document or raw VAT identifier.
import {fmt} from "./analysis.mjs";
export function reportModel({lines,checked,comparisons,territory,vatStatus,createdAt,sourceInfo}){
 if(!lines.length||lines.length!==checked.lines.length||lines.length!==comparisons.length)throw Error("Rapporto incoerente");
 const rows=lines.map((l,i)=>{
  const c=checked.lines[i],r=comparisons[i];
  return {title:"Voce "+(i+1)+" — "+l.description,details:[
   "Quantità: "+l.quantity+" · unità: "+(l.unit||"non indicata")+" · prezzo unitario netto: "+l.unitPrice+" € · IVA indicata: "+l.vatRate+"%",
   "Importo netto calcolato: "+fmt(c.net),
   c.delta===null?"Importo dichiarato mancante": "Differenza dichiarato-calcolato: "+fmt(c.delta),
   r.status==="compared"?"Riferimento "+r.code+" · "+fmt(r.reference)+" · differenza unitaria "+fmt(r.delta)+" · scostamento "+(Number(r.percent)/100).toFixed(2)+"% · fonte "+r.source+" · "+r.sheet+" riga "+r.row+" · "+r.description:"Confronto non effettuato: "+r.reason
  ]};
 });
 const matched=comparisons.filter(r=>r.status==="compared").length;
 return {createdAt,sourceInfo:sourceInfo||null,territory:territory||"Non indicato",rows,matched,count:rows.length,vatStatus:vatStatus||"Non verificata",totals:[
 "Imponibile: "+fmt(checked.net),...checked.tax.map(t=>"IVA "+(Number(t.rate)/100).toFixed(2)+"% su "+fmt(t.base)+": "+fmt(t.tax)),
 "IVA complessiva: "+fmt(checked.vat),"Totale calcolato: "+fmt(checked.total),
 checked.totalDelta===null?"Totale dichiarato non inserito":"Differenza totale dichiarato-calcolato: "+fmt(checked.totalDelta)
 ],limits:"Facsimile di laboratorio — non usare per documenti reali. Confronti eseguiti solo su riferimenti ammessi e vigenti con corrispondenza confermata. Le fonti alternative ammesse restano orientative. Le differenze non dimostrano frodi o irregolarità. Metodo: arrotondamento per riga, IVA per imponibile aggregato per aliquota indicata. Non valuta la correttezza fiscale delle aliquote, sconti, ritenute, agevolazioni e regimi speciali. Verifica P.IVA esclusivamente formale."};
}
export function renderReport(node,m){
 const doc=node.ownerDocument;node.replaceChildren();
 function add(parent,tag,text,cls){const e=doc.createElement(tag);e.textContent=text;if(cls)e.className=cls;parent.append(e);return e}
 add(node,"h1","PREVENTIVO OK");
 add(node,"p","MYTICS Solution · Rapporto di verifica — FACSIMILE\nData: "+m.createdAt+"\nTerritorio: "+m.territory+"\nVoci confrontate: "+m.matched+"/"+m.count,"report-meta");
 add(node,"p",m.limits,"report-warning");
 if(m.sourceInfo)add(node,"p",m.sourceInfo.text,"report-warning");
 add(node,"h2","Analisi delle voci");
 for(const r of m.rows){const section=add(node,"section","","report-line");add(section,"h2",r.title);for(const d of r.details)add(section,"p",d)}
 const total=add(node,"section","","report-totals");add(total,"h2","Riepilogo economico");for(const t of m.totals)add(total,"p",t);
 add(node,"h2","Controllo formale fornitore");add(node,"p",m.vatStatus);
 add(node,"p","Documento generato localmente. Nessun invio automatico.");
 node.hidden=false;
}
