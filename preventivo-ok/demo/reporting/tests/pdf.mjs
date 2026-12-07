import {chromium} from "playwright";import {mkdir,writeFile} from "node:fs/promises";import assert from "node:assert/strict";import {sampleReport} from "../model.mjs";import {renderPdf} from "../render-pdf.mjs";
await mkdir("output",{recursive:true});
const browser=await chromium.launch();
try{
 const sample=sampleReport(),pdf=await renderPdf(browser,sample);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.length>10000);await writeFile("output/PREVENTIVO-OK-FACSIMILE.pdf",pdf);
 const long={...sample,rows:Array.from({length:40},(_,i)=>({...sample.rows[i%4],number:i+1,description:"Voce sintetica "+(i+1)+" — "+"descrizione estesa della lavorazione ".repeat(20)}))};const large=await renderPdf(browser,long);assert.ok(large.length>pdf.length);await writeFile("output/test-long.pdf",large);console.log("PASS PDF A4 e documento lungo");
}finally{await browser.close()}
