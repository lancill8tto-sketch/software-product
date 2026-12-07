import {licenseAllows} from "./license-policy.mjs";
import {sourcePolicy} from "./source-policy.mjs";
import {localDate} from "./core.mjs";
const hash=/^[a-f0-9]{64}$/;
export function monitorAllows(record,catalog,now=new Date()){
 const t=Date.parse(record?.checked_at||""),age=now.getTime()-t,date=localDate(now);
 if(!record||!catalog||!["official","alternative"].includes(record.status)||!Number.isFinite(age)||age<0||age>14*86400000||record.name!==catalog.region||record.valid_until!==catalog.valid_until||String(record.source_edition)!==String(catalog.edition)||record.official_page!==catalog.official_page)return false;
 const policy=sourcePolicy(catalog,record.name,date);
 const kind=record.status==="official"?"institutional":"alternative";
 const sources=(record.latest_downloads||[]).filter(o=>o.kind===kind&&o.result==="downloaded");
 // Single-source catalogs only until reviewed multi-file manifest support is implemented.
 return policy.allowed&&policy.tier===record.status&&sources.length===1&&sources[0].sha256===catalog.source_sha256&&[sources[0].url,sources[0].final_url].includes(catalog.source_page);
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
 if(length>25*1024*1024)return null;
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>25*1024*1024)return null;
 const digest=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
 if(digest!==entry.sha256)return null;
 const catalog=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 return licenseAllows(catalog,entry)&&monitorAllows(record,catalog,now)?catalog:null;
}
