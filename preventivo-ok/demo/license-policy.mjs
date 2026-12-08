// A documentary license finding alone does not authorize distribution.
// No fallback from a missing license to CC BY: a reviewed legal basis is mandatory.
const text=(v,max=500)=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const https=v=>{try{const u=new URL(v);return typeof v==="string"&&u.protocol==="https:"&&!u.username&&!u.password}catch{return false}};
const hash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function licenseAllows(c,entry){
 const r=c?.rights;
 if(!r||!entry||entry.redistribution_approved!==true||!text(entry.approval_reference)||!text(r.authority)||!text(r.dataset)||!text(r.edition)||r.edition!==String(c.edition)||!https(r.evidence_url)||!https(r.license_url)||!text(r.license)||!text(r.attribution,1000)||!text(r.changes,1000)||!text(r.review_reference)||r.review_reference!==entry.rights_review_reference||r.commercial_use!==true||r.derivatives!==true||r.third_party_checked!==true||!hash(c.source_sha256)||r.source_sha256!==c.source_sha256||entry.rights_source_sha256!==c.source_sha256)return false;
 if(c.sources){
  const valid=s=>Array.isArray(s)&&s.length===c.sources.length&&s.every((x,i)=>x?.url===c.sources[i]?.url&&x?.sha256===c.sources[i]?.sha256);
  if(!valid(r.sources)||!valid(entry.rights_sources))return false;
 }
 if(!["explicit","statutory_review","written_permission"].includes(r.basis))return false;
 if(r.basis==="explicit"&&r.license==="CC BY 4.0"&&r.license_url!=="https://creativecommons.org/licenses/by/4.0/")return false;
 if(c.source_kind==="third_party"&&(!text(r.distributor)||r.alternative_rights_checked!==true))return false;
 return true;
}
export function attribution(c){
 const r=c?.rights;if(!r)return "";
 return ["Ente/fonte: "+r.authority,"Dataset: "+r.dataset,"Edizione: "+r.edition,"Licenza: "+r.license+" — "+r.license_url,"Evidenza: "+r.evidence_url,"Attribuzione: "+r.attribution,"Modifiche: "+r.changes,r.distributor?"Distributore: "+r.distributor:"","Nessun patrocinio o approvazione del servizio da parte dell'ente."].filter(Boolean).join(" · ");
}
