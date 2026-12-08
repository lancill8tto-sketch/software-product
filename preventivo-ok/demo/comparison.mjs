import {checkQuote,compareLine} from "./analysis.mjs";
import {sourcePolicy} from "./source-policy.mjs";
import {localDate} from "./core.mjs";
export const COVERAGE_MIN=70; // Provisional engineering criterion, not commercial approval.
const norm=s=>String(s??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
const stop=new Set(["della","delle","dello","dalla","dalle","dalla","dell","degli","alla","alle","con","per","nel","nella","nelle","dei","del","una","uno","che","tipo"]);
const words=s=>new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>=3&&!stop.has(w)));
const percent=(n,d)=>d>0n?Number(n*10000n/d)/100:0;
export function candidates(line,catalog,territory,date=localDate()){
 if(!sourcePolicy(catalog,territory,date).allowed)return [];
 const exact=String(line.code??"").trim(),query=words(line.description),unit=String(line.unit??"").trim(),result=[];
 for(const row of catalog.rows){
  if(row.code===exact&&exact){result.push({row,score:1,exact:true});continue}
  if(query.size<2||row.unit.trim()!==unit||row.unit.includes("%"))continue;
  const target=words(row.description);let common=0;
  for(const w of query)if(target.has(w))common++;
  const score=common/Math.max(query.size,target.size);
  if(common>=2&&score>=0.25)result.push({row,score,exact:false});
 }
 return result.sort((a,b)=>Number(b.exact)-Number(a.exact)||b.score-a.score||a.row.code.localeCompare(b.row.code)).slice(0,5);
}
export function analyseQuote({lines,declaredTotal,catalog,territory,acknowledged=false,date=localDate()}){
 const quote=checkQuote(lines,declaredTotal),policy=sourcePolicy(catalog,territory,date);
 const sourceAllowed=policy.allowed&&(!policy.requiresNotice||acknowledged===true);
 const comparisons=lines.map((l,i)=>{
  if(!sourceAllowed)return {status:"blocked",reason:policy.allowed?"Presa visione necessaria":"Catalogo non approvato o non vigente"};
  const c=compareLine(l,catalog,territory,date);
  if(c.status!=="compared")return c;
  const qty=quote.lines[i].quantity,referenceNet=(qty*c.referenceMicros+50000000n)/100000000n;
  return {...c,referenceNet,lineDelta:quote.lines[i].net-referenceNet};
 });
 const matched=comparisons.filter(x=>x.status==="compared").length;
 const matchedNet=quote.lines.reduce((a,l,i)=>a+(comparisons[i].status==="compared"?l.net:0n),0n);
 const comparableReference=comparisons.reduce((a,c)=>a+(c.referenceNet??0n),0n);
 const countCoverage=percent(BigInt(matched),BigInt(lines.length)),valueCoverage=percent(matchedNet,quote.net);
 const anomalies=quote.lines.flatMap((l,i)=>l.delta!==null&&l.delta!==0n?[{kind:"line_arithmetic",line:i+1,delta:l.delta}]:[]);
 if(quote.totalDelta!==null&&quote.totalDelta!==0n)anomalies.push({kind:"total_arithmetic",delta:quote.totalDelta});
 const eligible=sourceAllowed&&matched>0&&quote.net>0n&&countCoverage>=COVERAGE_MIN&&valueCoverage>=COVERAGE_MIN;
 return {quote,policy,comparisons,matched,matchedNet,countCoverage,valueCoverage,comparableReference,comparableDelta:matchedNet-comparableReference,anomalies,eligible,commercialEnabled:false,reason:!sourceAllowed?"Fonte non ammessa o presa visione mancante.":!eligible?"Copertura insufficiente delle voci o dell’imponibile.":"Copertura preliminare sufficiente; vendita ancora disabilitata."};
}
