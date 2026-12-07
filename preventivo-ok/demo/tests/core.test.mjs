import test from "node:test";import assert from "node:assert/strict";import {classify,dimensions,usable,lookup,pdfText} from "../core.mjs";
// Synthetic, intentionally unapproved fixture. No dependency on real catalog files.
const c={schema:1,region:"fixture",approval:"pending",valid_from:"2026-01-01",valid_until:"2026-12-31",rows:[]};
test("signature",()=>{assert.equal(classify(new TextEncoder().encode("%PDF-1.7")),"pdf");assert.throws(()=>classify(Uint8Array.from([1,2,3])))});
test("pixel bound",()=>{const [w,h]=dimensions(16000,12000);assert.ok(w*h<=16000000)});
test("catalog pending/expired/duplicate",()=>{assert.equal(usable(c,"2026-12-07"),false);const row={code:"SYNTHETIC",description:"Fixture not official",unit:"m",price_cents:100,source_sheet:"fixture",source_row:2},a={...c,approval:"verified",source_sha256:"a".repeat(64),reviewed_at:"2026-12-07",rows:[row]};assert.equal(lookup(a,"SYNTHETIC","2026-12-07"),row);assert.equal(lookup(a,"SYNTHETIC","2027-01-01"),null);assert.equal(usable({...a,rows:[row,row]},"2026-12-07"),false)});
test("text layout",()=>assert.equal(pdfText([{str:"ABC",hasEOL:true},{str:"123"}]),"ABC\n123"));
