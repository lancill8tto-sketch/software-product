import {usable,lookup,localDate} from "./core.mjs";
import {sourcePolicy} from "./source-policy.mjs";
// Strict Italian decimal input: no grouping separators, no silent OCR corrections.
// All arithmetic uses integer quantities with fixed decimal scale and BigInt.
function decimal(value,scale,label){
 const s=String(value??"").trim(),m=/^(\d{1,10})(?:[,.](\d+))?$/.exec(s);
 if(!m||(m[2]||"").length>scale)throw Error(label+": numero non valido (max "+scale+" decimali, senza separatori delle migliaia)");
 return BigInt(m[1])*10n**BigInt(scale)+BigInt((m[2]||"").padEnd(scale,"0")||"0");
}
const round=(a,b)=>{if(b<=0n)throw Error("Denominatore non valido");return a<0n?-round(-a,b):(a+b/2n)/b};
const money=v=>decimal(v,2,"Importo");
const fmt=n=>{const sign=n<0n?"−":"";const a=n<0n?-n:n;return sign+(a/100n).toString()+","+(a%100n).toString().padStart(2,"0")+" €"};
export {fmt};
export function italianVat(value){
 let s=String(value??"").trim().toUpperCase().replace(/^IT\s*/,"");
 if(!/^\d{11}$/.test(s)||/^0{11}$/.test(s))return {valid:false,status:"invalid",message:"Formato non valido: servono 11 cifre italiane."};
 let sum=0;for(let i=0;i<10;i++){let x=Number(s[i]);if(i%2===1){x*=2;if(x>9)x-=9}sum+=x}
 const valid=(10-sum%10)%10===Number(s[10]);
 return {valid,status:valid?"formal_only":"invalid",message:valid?"Controllo formale superato. Esistenza, intestazione e stato non verificati.":"Cifra di controllo non valida."};
}
export function lineCheck(line){
 const quantity=decimal(line.quantity,4,"Quantità"),unitPrice=decimal(line.unitPrice,4,"Prezzo unitario"),rate=decimal(line.vatRate,2,"Aliquota indicata");
 if(quantity===0n)throw Error("Quantità zero: verifica manuale");
 if(rate>10000n)throw Error("Aliquota oltre 100%");
 const net=round(quantity*unitPrice,1000000n);
 const declared=String(line.declaredNet??"").trim()===""?null:money(line.declaredNet);
 return {quantity,unitPrice,rate,net,declared,delta:declared===null?null:declared-net};
}
export function checkQuote(lines,declaredTotal){
 if(!Array.isArray(lines)||!lines.length||lines.length>200)throw Error("Inserire da 1 a 200 voci");
 const checked=lines.map((l,i)=>{try{return lineCheck(l)}catch(e){throw Error("Voce "+(i+1)+": "+e.message)}});
 const buckets=new Map();let net=0n;
 for(const l of checked){net+=l.net;buckets.set(l.rate,(buckets.get(l.rate)||0n)+l.net)}
 const tax=[...buckets].map(([rate,base])=>({rate,base,tax:round(base*rate,10000n)}));
 const vat=tax.reduce((a,t)=>a+t.tax,0n),total=net+vat,declared=String(declaredTotal??"").trim()===""?null:money(declaredTotal);
 return {lines:checked,net,vat,total,tax,declared,totalDelta:declared===null?null:declared-total};
}
export function compareLine(line,catalog,territory,date=localDate()){
 const p=sourcePolicy(catalog,territory,date);if(!p.allowed)return {status:"blocked",reason:"Catalogo non approvato o non vigente"};
 if(catalog.region!==territory)return {status:"blocked",reason:"Territorio non corrispondente"};
 if(!line.confirmMatch)return {status:"review",reason:"Confermare equivalenza di descrizione, inclusioni, unità e condizioni di esecuzione"};
 const ref=lookup({...catalog,approval:"verified"},String(line.code??""),date);if(!ref)return {status:"unmatched",reason:"Codice esatto non trovato"};
 if(String(line.unit??"").trim()!==ref.unit.trim()||ref.unit.includes("%"))return {status:"review",reason:"Unità differente o voce percentuale: confronto manuale"};
 if((ref.price_micros??ref.price_cents*10000)===0)return {status:"review",reason:"Riferimento zero: scostamento non calcolabile"};
 const actual=decimal(line.unitPrice,4,"Prezzo unitario")*100n,reference=BigInt(ref.price_micros??ref.price_cents*10000);
 const delta=actual-reference,percent=round(delta*10000n,reference);
 return {status:"compared",reference:BigInt(ref.price_cents),referenceMicros:reference,delta:round(delta,10000n),percent,source:catalog.sources?.[ref.source_index]?.url||catalog.source_page,sheet:ref.source_sheet,row:ref.source_row,description:ref.description,code:ref.code,sourceTier:p.tier};
}
