import test from "node:test";import assert from "node:assert/strict";import {readFileSync,readdirSync} from "node:fs";import {join} from "node:path";import {analyseQuote} from "../comparison.mjs";import {monitorAllows} from "../catalog-loader.mjs";import {scopeById} from "../catalog-scopes.mjs";import {licenseAllows} from "../license-policy.mjs";import {createInternalReport} from "../reporting/model.mjs";
const dir=process.env.PO_CANDIDATES,day="2026-12-08",now=new Date(day+"T12:00:00Z");
test("real candidate catalogs are isolated, precise and traceable",()=>{assert.ok(dir);const names=readdirSync(dir).filter(x=>x.endsWith(".json")&&x!=="summary.json");assert.equal(names.length,12);for(const n of names){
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
test("Tuscany selects correct source and refuses generic region or missing province",()=>{const r={id:"toscana",name:"Toscana",status:"official",latest_downloads:[{kind:"institutional",result:"downloaded",url:"https://example.invalid/2026-arezzo-csv.zip",sha256:"a".repeat(64)}]};assert.equal(scopeById([r],"toscana"),null);assert.equal(scopeById([r],"toscana-arezzo").latest_downloads.length,1);assert.equal(scopeById([r],"toscana-firenze").status,"blocked")});
