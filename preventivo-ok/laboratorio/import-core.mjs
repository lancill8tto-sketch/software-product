// Explicit-column mapping only. Never infer prices or VAT from unlabelled numbers.
const aliases={
 description:["descrizione","descrizione lavorazione","descrizione lavori","articolo","voce","lavorazione","descrizione articolo"],
 code:["codice","codice prezzario","codice articolo","cod"],
 unit:["um","u m","unita","unita misura","unita di misura","un mis"],
 quantity:["quantita","qta","qty"],
 unitPrice:["prezzo unitario","prezzo unitario netto","prezzo unitario senza iva","prezzo un","prezzo cad","p u"],
 declaredNet:["importo netto","totale netto","imponibile riga","importo riga netto","totale riga netto"],
 vatRate:["iva","aliquota iva","iva percentuale","aliquota","iva aliquota"]
};
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const byName=new Map(Object.entries(aliases).flatMap(([k,v])=>v.map(x=>[x,k])));
const required=["description","quantity","unitPrice"];
export const MAX_LINES=200;
export function parseDelimited(text,delimiter){
 if(text.length>500000)throw Error("Testo tabellare troppo esteso");
 const rows=[];let row=[],cell="",quoted=false,closed=false;
 function pushCell(){row.push(cell.trim());cell="";closed=false;if(row.length>80)throw Error("Troppe colonne")}
 function pushRow(){pushCell();rows.push(row);row=[];if(rows.length>1500)throw Error("Troppe righe")}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
  if(c===delimiter){pushCell();continue}
  if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;pushRow();continue}
  if(closed){if(c===" ")continue;throw Error("Campo CSV non valido")}
  if(c==='"'&&!cell){quoted=true;continue}
  cell+=c;
 }
 if(quoted)throw Error("Campo CSV non chiuso");
 if(row.length||cell||closed)pushRow();return rows;
}
function header(row){
 const m={};for(let i=0;i<row.length;i++){const k=byName.get(norm(row[i]));if(k){if(k in m)return null;m[k]=i}}
 return required.every(k=>k in m)?m:null;
}
function numberCandidate(v,vat=false){
 let s=String(v??"").trim();if(vat)s=s.replace(/\s*%$/,"").trim();
 // Ambiguous grouping or currency text left untouched/flagged, no guesses.
 return /^\d{1,10}(?:[,.]\d{1,4})?$/.test(s)?s:"";
}
export function proposals(tables){
 const lines=[],notes=[],extras=[];let matchedTables=0,unmapped=0,overflow=false;
 for(const table of tables){
  let map=null;
  for(let i=0;i<table.rows.length;i++){
   const row=table.rows[i].map(v=>String(v??"").trim());if(!row.some(Boolean))continue;
   const candidate=header(row);if(candidate){map=candidate;matchedTables++;continue}
   if(!map){unmapped++;continue}
   const value=k=>row[map[k]]||"";
   const desc=value("description"),q=value("quantity"),p=value("unitPrice");
   if(!desc||!q||!p){unmapped++;continue}
   if(lines.length>=MAX_LINES){overflow=true;continue}
   const item={description:desc,code:value("code"),unit:value("unit"),quantity:numberCandidate(q),unitPrice:numberCandidate(p),declaredNet:numberCandidate(value("declaredNet")),vatRate:numberCandidate(value("vatRate"),true),source:table.label+" · riga "+(i+1),confirmMatch:false};
   item.missing=["quantity","unitPrice","vatRate","unit"].filter(k=>!item[k]);
   if(value("declaredNet")&&!item.declaredNet)item.missing.push("declaredNet");
   lines.push(item);
  }
 }
 if(unmapped)notes.push(unmapped+" righe senza mappatura certa (intestazioni, note, totali o voci da trascrivere): controlla l'originale.");
 if(overflow)notes.push("Superato il limite di "+MAX_LINES+" voci. Non analizzare come documento completo; suddividi il file.");
 return {lines,notes,matchedTables,unmapped,overflow};
}
export function textTables(text,label="Testo"){
 const raw=String(text??"").replace(/^\uFEFF/,"");if(raw.length>500000)throw Error("Testo troppo esteso");
 const candidates=[];
 for(const d of ["\t",";","|",","]){try{const rows=parseDelimited(raw,d);if(rows.some(header))candidates.push({label,rows})}catch{}}
 // For PDF/OCR with tabular columns separated by repeated whitespace.
 const fixed=raw.split(/\r?\n/).map(x=>x.trim().split(/ {2,}/));if(fixed.some(header))candidates.push({label,rows:fixed});
 if(!candidates.length)return [];
 candidates.sort((a,b)=>proposals([b]).lines.length-proposals([a]).lines.length);
 return [candidates[0]];
}
export function textMetadata(text){
 const raw=String(text??"");
 const v=[...raw.matchAll(/\b(?:partita\s+iva|p\s*\.?\s*iva)\s*[:=]?\s*(?:IT\s*)?(\d{11})(?!\d)/gi)].map(m=>m[1]);
 const t=[...raw.matchAll(/\b(?:totale\s+(?:iva\s+inclusa|complessivo)|totale\s+da\s+pagare)\s*[:=]?\s*(?:€\s*)?(\d{1,10}(?:[,.]\d{1,2})?)(?![\d,.])/gi)].map(m=>m[1]);
 return {supplierVat:new Set(v).size===1?v[0]:"",declaredTotal:new Set(t).size===1?t[0]:""};
}
export function pdfTableText(items){
 // Group horizontal text by baseline, retain larger horizontal gaps as column separators.
 const rows=[];
 for(const x of items){if(typeof x.str!=="string"||!x.str.trim()||!Array.isArray(x.transform))continue;const [px,py]=x.transform.slice(4,6);
  if(!Number.isFinite(px)||!Number.isFinite(py))continue;
  let row=rows.find(r=>Math.abs(r.y-py)<=2);if(!row){row={y:py,items:[]};rows.push(row)}row.items.push({x:px,w:Number(x.width)||0,s:x.str.trim()});
 }
 return rows.sort((a,b)=>b.y-a.y).map(r=>{let last=null,s="";for(const i of r.items.sort((a,b)=>a.x-b.x)){s+=(last===null?"":i.x-last>8?"  ":" ")+i.s;last=i.x+i.w}return s}).join("\n");
}
