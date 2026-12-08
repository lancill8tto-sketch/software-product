import test from "node:test";import assert from "node:assert/strict";import {readFileSync,readdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";import {createHash} from "node:crypto";import {tmpdir} from "node:os";import {trustedCatalog} from "../../backend-commerce/analyses.mjs";import {join} from "node:path";import {analyseQuote} from "../comparison.mjs";import {monitorAllows} from "../catalog-loader.mjs";import {scopeById} from "../catalog-scopes.mjs";import {licenseAllows} from "../license-policy.mjs";import {createInternalReport} from "../reporting/model.mjs";
const dir=process.env.PO_CANDIDATES,day="2026-12-08",now=new Date(day+"T12:00:00Z");
test("real candidate catalogs are isolated, precise and traceable",{skip:!dir},()=>{assert.ok(dir);const names=readdirSync(dir).filter(x=>x.endsWith(".json")&&x!=="summary.json");assert.equal(names.length,12);for(const n of names){
 const raw=JSON.parse(readFileSync(join(dir,n),"utf8"));assert.equal(raw.approval,"candidate");assert.equal(raw.reuse_approved,false);assert.equal(new Set(raw.rows.map(r=>r.code)).size,raw.rows.length);
 assert.ok(raw.rows.length>100);assert.ok(raw.rows.every(r=>Number.isSafeInteger(r.price_micros)&&r.price_micros>0&&r.source_index>=0&&r.source_index<raw.sources.length));
 // Ephemeral test-only approval, never written to disk or used by production.
 const c={...raw,approval:"verified",technical_review:true,reuse_approved:true,scope_review:true,monitor_current:true,reviewed_at:day,last_checked:day,valid_from:"2026-01-01",valid_until:"2026-12-31"};
 const record={id:c.id,name:c.region,status:"official",checked_at:day+"T08:00:00Z",valid_until:c.valid_until,source_edition:c.edition,official_page:c.official_page,latest_downloads:c.sources.map(s=>({...s,kind:"institutional",result:"downloaded"})),...(c.region_id==="toscana"?{parent_id:"toscana"}:{})};
 assert.equal(monitorAllows(record,raw,now),false);assert.equal(monitorAllows(record,c,now),true);assert.equal(monitorAllows({...record,latest_downloads:record.latest_downloads.slice(1)},c,now),false);assert.equal(licenseAllows(c,{}),false);
 const row=c.rows.find(r=>r.price_micros%100!==0)||c.rows[Math.floor(c.rows.length/2)];
 const line={description:row.description,code:row.code,unit:row.unit,quantity:"3",unitPrice:"100",vatRate:"22",confirmMatch:true};
 const args={lines:[line],catalog:c,territory:c.region,date:day};
 const result=analyseQuote(args);assert.equal(result.matched,1);assert.equal(result.comparisons[0].referenceMicros,BigInt(row.price_micros));assert.equal(result.comparableReference,(3n*BigInt(row.price_micros)+5000n)/10000n);
 assert.equal(result.comparisons[0].source,c.sources[row.source_index].url);
 assert.equal(analyseQuote({...args,territory:"Territorio errato"}).eligible,false);
 assert.equal(analyseQuote({...args,lines:[{...line,confirmMatch:false}]}).eligible,false);
 assert.equal(analyseQuote({...args,date:"2027-01-01"}).eligible,false);
 const model=createInternalReport({lines:[line],catalog:c,record,now});assert.equal(model.rows[0].comparison.source,c.sources[row.source_index].url);assert.match(model.source.text,/SHA-256/);console.log("PASS real comparison",c.id,c.rows.length);
 }});
test("Tuscany selects correct source and refuses generic region or missing province",()=>{const r={id:"toscana",name:"Toscana",source_edition:"2026",status:"official",latest_downloads:[{kind:"institutional",result:"downloaded",url:"https://example.invalid/2026-arezzo-csv.zip",sha256:"a".repeat(64)}]};assert.equal(scopeById([r],"toscana"),null);assert.equal(scopeById([r],"toscana-arezzo").latest_downloads.length,1);assert.equal(scopeById([r],"toscana-firenze").status,"blocked")});

test("private loader handles full sized real catalog and rejects incomplete approval",{skip:!dir},async()=>{
 const raw=JSON.parse(readFileSync(join(dir,"toscana-arezzo.json"),"utf8"));
 const others=readdirSync(dir).filter(n=>n.startsWith("toscana-")&&n.endsWith(".json")).map(n=>JSON.parse(readFileSync(join(dir,n),"utf8")).sources[0]);
 assert.equal(others.length,10);
 const rights={authority:"Synthetic approval for test only",dataset:"Test copy",edition:"2026",license:"CC BY 4.0",license_url:"https://creativecommons.org/licenses/by/4.0/",evidence_url:"https://example.invalid/test",attribution:"Test",changes:"Test",review_reference:"fixture",commercial_use:true,derivatives:true,third_party_checked:true,basis:"explicit",source_sha256:raw.source_sha256,sources:raw.sources};
 const c={...raw,rights,approval:"verified",technical_review:true,reuse_approved:true,scope_review:true,monitor_current:true,reviewed_at:day,last_checked:day,valid_from:"2026-01-01",valid_until:"2026-12-31"};
 const record={id:"toscana",name:"Toscana",status:"official",checked_at:day+"T08:00:00Z",valid_until:c.valid_until,source_edition:c.edition,official_page:c.official_page,latest_downloads:others.map(s=>({...s,kind:"institutional",result:"downloaded"}))};
 const d=mkdtempSync(join(tmpdir(),"po-real-loader-"));
 try{const b=Buffer.from(JSON.stringify(c));assert.ok(b.length>25*1024*1024&&b.length<32*1024*1024);
 const manifest={schema:1,catalogs:{[c.id]:{redistribution_approved:true,approval_reference:"fixture",rights_review_reference:"fixture",rights_source_sha256:c.source_sha256,rights_sources:c.sources,sha256:createHash("sha256").update(b).digest("hex")}}};
 writeFileSync(join(d,c.id+".json"),b);writeFileSync(join(d,"catalog-status.json"),JSON.stringify({schema:1,territories:[record]}));writeFileSync(join(d,"manifest.json"),JSON.stringify(manifest));
 const loaded=await trustedCatalog(d,c.id,now,true);assert.equal(loaded.catalog.rows.length,raw.rows.length);
 await assert.rejects(()=>trustedCatalog(d,"toscana",now,true));
 writeFileSync(join(d,"catalog-status.json"),JSON.stringify({schema:1,territories:[{...record,latest_downloads:record.latest_downloads.slice(1)}]}));
 await assert.rejects(()=>trustedCatalog(d,c.id,now,true));
 console.log("PASS full-size provincial loader",b.length,"bytes");
 }finally{rmSync(d,{recursive:true,force:true})}
});
