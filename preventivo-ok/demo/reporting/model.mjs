import {analyseQuote} from "../comparison.mjs";
import {monitorAllows} from "../catalog-loader.mjs";
import {fmt,italianVat} from "../analysis.mjs";
import {sourceReport} from "../source-policy.mjs";
import {localDate} from "../core.mjs";
const pct=n=>Number(n).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
const money=fmt;
const exactRef=m=>{const s=(m%1000000n).toString().padStart(6,"0").replace(/0+$/,"").padEnd(2,"0");return (m/1000000n).toString()+","+s+" €"};
const sign=n=>n>0n?"+"+money(n):money(n);
const dateText=d=>new Intl.DateTimeFormat("it-IT",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Rome"}).format(d)+" (Italia)";
const clean=s=>String(s??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").slice(0,2000);
function model({lines,result,territory,acknowledged,vatStatus,createdAt,sample}){
 const q=result.quote;
 if(!lines.length||lines.length!==q.lines.length||lines.length!==result.comparisons.length)throw Error("Rapporto incoerente");
 const rows=lines.map((l,i)=>{
  const c=q.lines[i],r=result.comparisons[i],matched=r.status==="compared";
  return {number:i+1,description:clean(l.description),quantity:clean(l.quantity),unit:clean(l.unit)||"Non indicata",unitPrice:clean(l.unitPrice)+" €",vat:clean(l.vatRate)+"%",net:money(c.net),declared:c.declared===null?"Non indicato":money(c.declared),arithmetic:c.delta===null?"Non verificabile":sign(c.delta),arithmeticStatus:c.delta===null?"non verificabile":c.delta===0n?"coerente":"differenza",comparison:matched?{status:"Confrontata",code:clean(r.code),description:clean(r.description),unitPrice:exactRef(r.referenceMicros),delta:sign(r.delta),percentage:(r.percent>0n?"+":"")+pct(Number(r.percent)/100),referenceNet:money(r.referenceNet),lineDelta:sign(r.lineDelta),source:clean(r.source),sheet:clean(r.sheet),row:r.row,direction:r.lineDelta>0n?"Sopra il riferimento":r.lineDelta<0n?"Sotto il riferimento":"Allineata al riferimento"}:{status:"Non confrontata",reason:clean(r.reason)}};
 });
 const matched=result.matched>0;
 return {version:"PO-REPORT-1",sample,createdAt:dateText(createdAt),territory:clean(territory),coverage:{matched:result.matched,count:lines.length,byCount:pct(result.countCoverage),byValue:pct(result.valueCoverage),eligible:result.eligible},totals:{net:money(q.net),vat:money(q.vat),total:money(q.total),declared:q.declared===null?"Non indicato":money(q.declared),difference:q.totalDelta===null?"Non verificabile":sign(q.totalDelta),tax:q.tax.map(x=>({rate:pct(Number(x.rate)/100),base:money(x.base),tax:money(x.tax)}))},compared:matched?{quoted:money(result.matchedNet),reference:money(result.comparableReference),difference:sign(result.comparableDelta),excluded:money(q.net-result.matchedNet)}:null,anomalies:result.anomalies.map(a=>({label:a.kind==="line_arithmetic"?"Voce "+a.line+" — importo netto":"Totale dichiarato",difference:sign(a.delta)})),rows,source:sourceReport(result.policy,acknowledged),vatStatus:vatStatus||"Non verificata",limits:["Il riferimento è orientativo: i prezzari pubblici non sono tariffe obbligatorie dei lavori privati. Differenze di prezzo non dimostrano frodi, irregolarità o congruità legale.","Il confronto riguarda soltanto le lavorazioni con codice, unità ed equivalenza confermati. Gli importi delle voci non confrontate non sono inclusi nel confronto economico.","Calcolo: arrotondamento per riga; IVA per imponibile aggregato per aliquota indicata. Non valuta agevolazioni, regimi fiscali, sconti o ritenute non inseriti.","La verifica della partita IVA è esclusivamente formale; non attesta esistenza, intestazione o stato."]};
}
export function createInternalReport({lines,declaredTotal,catalog,record,acknowledged=false,supplierVat="",now=new Date()}){
 // Internal rendering only; P05 must authorize the order before invoking this function.
 if(!monitorAllows(record,catalog,now))throw Error("Catalogo non ammesso");
 const territory=record.name,date=localDate(now);
 const result=analyseQuote({lines,declaredTotal,catalog,territory,acknowledged,date});
 if(!result.eligible)throw Error("Copertura insufficiente o presa visione mancante");
 return model({lines,result,territory,acknowledged,createdAt:now,sample:false,vatStatus:String(supplierVat).trim()?italianVat(supplierVat).message:"Non verificata"});
}
export function sampleReport(){
 const date="2026-12-07",now=new Date(date+"T12:00:00Z");
 const rows=[{code:"DEMO.001",description:"Tinteggiatura interna (dato inventato)",unit:"m²",price_cents:1000,source_sheet:"Esempio",source_row:1},{code:"DEMO.002",description:"Preparazione pareti (dato inventato)",unit:"m²",price_cents:600,source_sheet:"Esempio",source_row:2},{code:"DEMO.003",description:"Posa battiscopa (dato inventato)",unit:"m",price_cents:800,source_sheet:"Esempio",source_row:3}];
 const catalog={schema:1,region:"Territorio dimostrativo",edition:"Esempio 2026",revision:"FACSIMILE",approval:"verified",source_kind:"official",source_sha256:"a".repeat(64),reviewed_at:date,valid_from:"2026-01-01",valid_until:"2026-12-31",last_checked:date,monitor_current:true,reuse_approved:true,technical_review:true,scope_review:true,official_page:"https://example.invalid/official",source_page:"https://example.invalid/sample",rows};
 const line=(r,quantity,unitPrice,declaredNet)=>({description:r.description,code:r.code,unit:r.unit,quantity,unitPrice,declaredNet,vatRate:"22",confirmMatch:true});
 const lines=[line(rows[0],"50","12","600"),line(rows[1],"50","5","250"),line(rows[2],"30","8","240"),{description:"Trasporto (dato inventato)",unit:"pz",quantity:"1",unitPrice:"60",declaredNet:"65",vatRate:"22",code:"",confirmMatch:false}];
 const result=analyseQuote({lines,declaredTotal:"1410",catalog,territory:catalog.region,date});
 const m=model({lines,result,territory:catalog.region,acknowledged:false,createdAt:now,sample:true,vatStatus:"Non verificata — esempio inventato"});
 m.source={tier:"sample",text:"Fonte completamente inventata a scopo dimostrativo. Nessuna voce o prezzo proviene da un prezzario reale; nessuna fonte istituzionale è stata approvata tramite questo facsimile."};
 for(const r of m.rows)if(r.comparison.code)r.comparison.source="Dataset sintetico — non ufficiale";
 return m;
}
