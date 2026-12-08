import {attribution} from "./license-policy.mjs";
import {usable,localDate} from "./core.mjs";
export const NOTICE_VERSION="PO-ALT-2026-12-07-v1";
export const NOTICE="Per il territorio selezionato, i dati attualmente disponibili provengono da fonti di terze parti e non sono stati integralmente verificati rispetto al prezziario ufficiale regionale o provinciale. Potrebbero pertanto presentare differenze, omissioni o incongruenze rispetto ai valori ufficiali vigenti. MYTICS Solution non garantisce la piena corrispondenza di tali dati con il prezziario istituzionale. L'analisi ha carattere orientativo e non sostituisce la consultazione delle fonti ufficiali.";
export const ACK="Dichiaro di aver letto e compreso le limitazioni sopra indicate e desidero proseguire con l'analisi.";
const https=s=>{try{return new URL(s).protocol==="https:"}catch{return false}};
export function sourcePolicy(c,territory,date=localDate()){
 const blocked={tier:"blocked",allowed:false,requiresNotice:false,reason:"Catalogo non approvato, non vigente o privo delle verifiche necessarie."};
 if(!c||!territory||c.region!==territory||!String(c.edition??"").trim()||!https(c.source_page)||!https(c.official_page)||c.reuse_approved!==true||c.technical_review!==true||c.scope_review!==true||c.monitor_current!==true||!c.reviewed_at||!c.last_checked||!/^\d{4}-\d{2}-\d{2}$/.test(c.last_checked)||c.last_checked>date)return blocked;
 const age=(Date.parse(date+"T00:00:00Z")-Date.parse(c.last_checked+"T00:00:00Z"))/86400000;
 if(!Number.isFinite(age)||age>14)return blocked;
 const official=c.source_kind==="official"&&c.approval==="verified";
 const alternative=c.source_kind==="third_party"&&c.approval==="alternative_eligible";
 if(!official&&!alternative||!usable({...c,approval:"verified"},date))return blocked;
 const identity={territory,edition:String(c.edition),source:c.source_page,officialSource:c.official_page,sha256:c.source_sha256,sources:c.sources||null,validUntil:c.valid_until,revision:String(c.revision??""),attribution:attribution(c)};
 return {tier:official?"official":"alternative",allowed:true,requiresNotice:alternative,identity,noticeVersion:alternative?NOTICE_VERSION:null,noticeText:alternative?NOTICE:null,ackText:alternative?ACK:null};
}
export function sourceReport(p,accepted=false){
 if(!p?.allowed)return {tier:"blocked",text:"Confronto con prezziario non disponibile: fonte non approvata o non vigente."};
 const i=p.identity;return {tier:p.tier,text:"Territorio: "+i.territory+" · Edizione: "+i.edition+" · Revisione: "+i.revision+" · Fonte: "+i.source+" · Fonte istituzionale: "+i.officialSource+" · SHA-256: "+i.sha256+" · Vigenza fino al "+i.validUntil+(i.sources?"\nFile di origine: "+i.sources.map(s=>s.url+" · SHA-256 "+s.sha256).join("\n"):"")+(i.attribution?"\n"+i.attribution:"")+(p.requiresNotice?"\n"+p.noticeText+"\nPresa visione locale (facsimile): "+(accepted?"sì":"no"):"\nFonte ufficiale verificata.")};
}
