import {randomUUID,createHash} from "node:crypto";
import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {scopeById} from "../demo/catalog-scopes.mjs";
import {licenseAllows} from "../demo/license-policy.mjs";
import {monitorAllows,MAX_CATALOG_BYTES} from "../demo/catalog-loader.mjs";
import {analyseQuote} from "../demo/comparison.mjs";
import {localDate} from "../demo/core.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const bounded=(s,max,required=false)=>{must(typeof s==="string"&&s.length<=max&&(!required||s.trim())&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),"Invalid structured field");return s.trim()};
export async function trustedCatalog(directory,id,now=new Date(),requireRights=false){
 must(typeof id==="string"&&/^[a-z0-9-]{1,60}$/.test(id),"Invalid territory");
 async function bytes(path,max){const full=join(directory,path);must((await stat(full)).size<=max,"Catalog exceeds limit");return readFile(full)}
 const parse=b=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));
 const [status,manifest]=await Promise.all([bytes("catalog-status.json",2*1024*1024).then(parse),bytes("manifest.json",1024*1024).then(parse)]);
 const record=status.schema===1&&scopeById(status.territories,id),entry=manifest.schema===1&&manifest.catalogs?.[id];
 must(record&&entry?.redistribution_approved===true&&typeof entry.approval_reference==="string"&&entry.approval_reference.trim()&&/^[a-f0-9]{64}$/.test(entry.sha256),"Catalog not approved");
 const raw=await bytes(id+".json",MAX_CATALOG_BYTES);must(createHash("sha256").update(raw).digest("hex")===entry.sha256,"Catalog integrity mismatch");
 const catalog=parse(raw);must(!requireRights||licenseAllows(catalog,entry),"Catalog rights not approved");must(monitorAllows(record,catalog,now),"Catalog unavailable");return {record,catalog};
}
export function normalizeAnalysis(body){
 must(body&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).every(k=>["territory","lines","declaredTotal","supplierVat","confirmed"].includes(k)),"Only structured data allowed");
 must(body.confirmed===true&&Array.isArray(body.lines)&&body.lines.length>0&&body.lines.length<=200,"Confirm quote lines");
 const lines=body.lines.map(l=>{
  must(l&&typeof l==="object"&&!Array.isArray(l)&&Object.keys(l).every(k=>["description","code","unit","quantity","unitPrice","vatRate","declaredNet","confirmMatch"].includes(k)),"Invalid line fields");
  return {description:bounded(l.description,2000,true),code:bounded(l.code??"",128),unit:bounded(l.unit??"",80),quantity:bounded(l.quantity,24,true),unitPrice:bounded(l.unitPrice,24,true),vatRate:bounded(l.vatRate,12,true),declaredNet:bounded(l.declaredNet??"",24),confirmMatch:l.confirmMatch===true};
 });
 const territory=bounded(body.territory,60,true);must(/^[a-z0-9-]+$/.test(territory),"Invalid territory");
 return {territory,lines,declaredTotal:bounded(body.declaredTotal??"",24),supplierVat:bounded(body.supplierVat??"",14),confirmed:true};
}
export class Analyses{
 constructor({loadCatalog,maxEntries=30}){this.loadCatalog=loadCatalog;this.maxEntries=maxEntries;this.entries=new Map()}
 sweep(now){for(const [id,a] of this.entries)if(a.expires<=now)this.entries.delete(id)}
 async create(body,auth,now=Date.now()){
  must(auth?.verified===true,"Authentication required");this.sweep(now);must(this.entries.size<this.maxEntries&&[...this.entries.values()].filter(a=>a.ownerId===auth.ownerId).length<3,"Too many active analyses");
  const input=normalizeAnalysis(body),{catalog,record}=await this.loadCatalog(input.territory,new Date(now));
  must(monitorAllows(record,catalog,new Date(now)),"Catalog unavailable");
  const preview=analyseQuote({...input,territory:record.name,catalog,acknowledged:false,date:localDate(new Date(now))});
  const a={...input,id:randomUUID(),ownerId:auth.ownerId,contactHash:auth.contactHash,catalog,record,expires:now+1800000};
  this.entries.set(a.id,a);return {a,preview};
 }
 async get(id,auth,now=Date.now()){
  this.sweep(now);const a=this.entries.get(id);must(auth?.verified===true&&a?.ownerId===auth.ownerId&&a.contactHash===auth.contactHash,"Analysis unavailable");
  const {catalog,record}=await this.loadCatalog(a.territory,new Date(now));must(monitorAllows(record,catalog,new Date(now))&&JSON.stringify(record.latest_downloads)===JSON.stringify(a.record.latest_downloads)&&catalog.source_sha256===a.catalog.source_sha256&&JSON.stringify(catalog)===JSON.stringify(a.catalog),"Catalog changed; repeat analysis");
  return a;
 }
 forget(id){this.entries.delete(id)}
}
