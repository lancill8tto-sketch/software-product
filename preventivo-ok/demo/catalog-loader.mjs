import {licenseAllows} from "./license-policy.mjs";
import {sourcePolicy} from "./source-policy.mjs";
import {localDate} from "./core.mjs";
const hash=/^[a-f0-9]{64}$/;
export const MAX_CATALOG_BYTES=32*1024*1024;
export function monitorAllows(record,catalog,now=new Date()){
 const t=Date.parse(record?.checked_at||""),age=now.getTime()-t,date=localDate(now);
 if(!record||!catalog||!["official","alternative"].includes(record.status)||!Number.isFinite(age)||age<0||age>14*86400000||record.name!==catalog.region||record.valid_until!==catalog.valid_until||String(record.source_edition)!==String(catalog.edition)||record.official_page!==catalog.official_page)return false;
 const policy=sourcePolicy(catalog,record.name,date);
 const kind=record.status==="official"?"institutional":"alternative";
 const sources=(record.latest_downloads||[]).filter(o=>o.kind===kind&&o.result==="downloaded");
 if(!policy.allowed||policy.tier!==record.status)return false;
 if(record.parent_id&&(catalog.region_id!==record.parent_id||catalog.id!==record.id))return false;
 if(!catalog.sources)return sources.length===1&&sources[0].sha256===catalog.source_sha256&&[sources[0].url,sources[0].final_url].includes(catalog.source_page);
 if(!Array.isArray(catalog.sources)||!catalog.sources.length||catalog.sources.length!==sources.length)return false;
 const seen=new Set();
 return catalog.sources.every(s=>{if(!s||!hash.test(s.sha256)||typeof s.url!=="string"||seen.has(s.url))return false;seen.add(s.url);return sources.filter(o=>o.sha256===s.sha256&&[o.url,o.final_url].includes(s.url)).length===1})&&catalog.source_page===catalog.sources[0].url&&(catalog.sources.length!==1||catalog.source_sha256===catalog.sources[0].sha256);
}
export async function loadApproved(record,{signal,now=new Date()}={}){
 if(!record||!["official","alternative"].includes(record.status)||!/^[a-z0-9-]+$/.test(record.id))return null;
 const manifest=await fetch("./demo/catalogs/manifest.json",{cache:"no-store",credentials:"omit",signal});
 if(!manifest.ok)return null;
 const m=await manifest.json(),entry=m?.catalogs?.[record.id];
 if(m.schema!==1||!entry||!hash.test(entry.sha256)||!entry.approval_reference||!entry.redistribution_approved)return null;
 const response=await fetch("./demo/catalogs/"+record.id+".json",{cache:"no-store",credentials:"omit",signal});
 if(!response.ok)return null;
 const length=Number(response.headers.get("content-length")||0);
 if(length>MAX_CATALOG_BYTES)return null;
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>MAX_CATALOG_BYTES)return null;
 const digest=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
 if(digest!==entry.sha256)return null;
 const catalog=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 return licenseAllows(catalog,entry)&&monitorAllows(record,catalog,now)?catalog:null;
}
