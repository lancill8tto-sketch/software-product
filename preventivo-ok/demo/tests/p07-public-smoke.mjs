import {chromium} from "playwright";
import * as XLSX from "xlsx";
import {zipSync,strToU8} from "fflate";
import assert from "node:assert/strict";
const base="http://127.0.0.1:4173/",browser=await chromium.launch();
try{
 const page=await browser.newPage(),external=[],writes=[],errors=[];
 page.on("pageerror",e=>errors.push(String(e)));
 await page.route("**/*",route=>{const r=route.request();if(r.url()==="https://preventivo.myticssolution.com/api/status"&&r.method()==="GET"){return route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({service:"PREVENTIVO OK",salesEnabled:false,amountCents:1500,currency:"EUR"})})}if(!r.url().startsWith(base)){external.push(r.url());return route.abort()}if(r.method()!=="GET"){writes.push(r.method());return route.abort()}return route.continue()});
 await page.goto(base+"preventivo-ok/");
 const $=s=>page.locator(s);
 await $("#po-service-state").filter({hasText:/acquisti non disponibili/i}).waitFor();assert.equal(await $("#po-service-live").isVisible(),false);assert.equal(await $("#domande-frequenti").isVisible(),true);
 const rows=[["Descrizione","UM","Quantità","Prezzo unitario","Importo netto","IVA"],["Voce inventata","m²",2,100,200,22]];
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Preventivo");
 const xml='<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl>'+rows.map(r=>'<w:tr>'+r.map(v=>'<w:tc><w:p><w:r><w:t>'+v+'</w:t></w:r></w:p></w:tc>').join("")+'</w:tr>').join("")+'</w:tbl></w:body></w:document>';
 const csv=Buffer.from(rows.map(r=>r.join(";")).join("\n"));
 const fixtures=[["csv",csv],["txt",csv],["docx",Buffer.from(zipSync({"word/document.xml":strToU8(xml)}))],...["xls","xlsx","ods"].map(ext=>[ext,XLSX.write(wb,{type:"buffer",bookType:ext})])];
 async function read(ext,buffer,force=false){await $("#po-clear").click();await $("#po-demo-file").setInputFiles({name:"fixture."+ext,mimeType:"application/octet-stream",buffer});if(force)await $("#po-force-ocr").check();await $("#po-import").click();await $("#po-import-status").filter({hasText:/^Lettura (completata|non completata)/}).waitFor({timeout:190000});assert.match(await $("#po-import-status").innerText(),/^Lettura completata/);assert.equal(await $("#po-apply").isDisabled(),true)}
 for(const [ext,buffer] of fixtures){await read(ext,buffer);await $("#po-extract-review").check();await $("#po-apply").click();assert.equal(await $("#po-lines [data-key=description]").first().inputValue(),"Voce inventata");assert.equal(await $("#po-lines [data-key=quantity]").first().inputValue(),"2");assert.equal(await $("#po-confirm").isChecked(),false);console.log("PASS "+ext)}
 for(const ext of ["png","jpg","webp"]){const img=await page.evaluate(ext=>{const c=document.createElement("canvas");c.width=1000;c.height=300;const x=c.getContext("2d");x.fillStyle="white";x.fillRect(0,0,1000,300);x.fillStyle="black";x.font="bold 60px Arial";x.fillText("PREVENTIVO 123",50,120);return c.toDataURL("image/"+(ext==="jpg"?"jpeg":ext)).split(",")[1]},ext);await read(ext,Buffer.from(img,"base64"));assert.match(await $("#po-extract").inputValue(),/PREVENTIVO\s+123/i);console.log("PASS OCR "+ext)}
 const stream="BT /F1 14 Tf 50 700 Td (PREVENTIVO TESTO DIGITALE 1234567890 ABCDEFG) Tj ET",objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Length "+(stream.length+1)+" >>\nstream\n"+stream+"\nendstream"];
 let s="%PDF-1.4\n",offsets=[];for(let i=0;i<objects.length;i++){offsets.push(s.length);s+=(i+1)+" 0 obj\n"+objects[i]+"\nendobj\n"}const xref=s.length;s+="xref\n0 6\n0000000000 65535 f \n"+offsets.map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 await read("pdf",Buffer.from(s));assert.match(await $("#po-extract").inputValue(),/PREVENTIVO TESTO DIGITALE/);await read("pdf",Buffer.from(s),true);assert.match(await $("#po-extract-methods").innerText(),/OCR/);assert.match(await $("#po-extract").inputValue(),/PREVENTIVO/i);console.log("PASS PDF e OCR forzato");
 await $("#po-extract").fill("Descrizione;Quantità;Prezzo unitario;IVA\nCorrezione;1;10;22");assert.equal(await $("#po-apply").isDisabled(),true);await $("#po-reparse").click();await $("#po-extract-review").check();await $("#po-apply").click();assert.equal(await $("#po-lines [data-key=description]").first().inputValue(),"Correzione");await $("#po-clear").click();assert.equal(await $("#po-extract").inputValue(),"");assert.equal(await $("#po-demo-file").inputValue(),"");assert.equal(await $("#po-lines [data-key=description]").first().inputValue(),"");
 await $("#po-demo-file").setInputFiles({name:"invalid.pdf",mimeType:"application/pdf",buffer:Buffer.from("not pdf")});await $("#po-import").click();await $("#po-import-status").filter({hasText:/^Lettura non completata/}).waitFor();assert.equal(await $("#po-extract-panel").isVisible(),false);assert.equal(await $("#po-demo-file").inputValue(),"C:\\fakepath\\invalid.pdf");await $("#po-clear").click();
 assert.equal(await page.getByRole("button",{name:"Procedi al pagamento — non attivo"}).isDisabled(),true);
 assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,""]);console.log("PASS sessione, conferme, errore, pagamento bloccato e nessuna richiesta esterna");
}finally{await browser.close()}
