import {initAnalysis} from "./analysis-ui.mjs";
import * as pdf from "./vendor/pdf/pdf.mjs";
import {classify,dimensions,MAX_BYTES,MAX_PAGES,usable,lookup,pdfText} from "./core.mjs";
const $=id=>document.getElementById(id),url=p=>new URL(p,import.meta.url).href;
pdf.GlobalWorkerOptions.workerSrc=url("./vendor/pdf/pdf.worker.mjs");
let busy=false,worker=null,catalog=null;const status=t=>$("status").textContent=t;
function lock(b){busy=b;for(const k of ["file","clear","clearBottom","force","output","review"])$(k).disabled=b;$("read").disabled=b||!$("file").files.length}
function reset(){if(busy)return;$("file").value="";$("force").checked=false;$("code").value="";$("output").value="";$("pages").replaceChildren();$("review").checked=false;$("result").textContent="";status("Seleziona un documento di prova.");lock(false)}
async function recognize(canvas){
 if(!worker)worker=await globalThis.Tesseract.createWorker("ita",1,{workerPath:url("./vendor/ocr/worker.min.js"),corePath:url("./vendor/ocr/core/"),langPath:url("./vendor/ocr/lang"),workerBlobURL:false,cacheMethod:"none",logger:m=>{if(m.status==="recognizing text")status("OCR locale "+Math.round(m.progress*100)+"%")}});
 const {data}=await worker.recognize(canvas);return {text:data.text.trim(),method:"OCR",confidence:Math.round(data.confidence)};
}
async function extract(file){
 if(!file.size||file.size>MAX_BYTES)throw Error("File vuoto o troppo grande");
 const bytes=new Uint8Array(await file.arrayBuffer()),kind=classify(bytes),results=[];
 if(kind==="pdf"){const task=pdf.getDocument({data:bytes,isEvalSupported:false,cMapUrl:url("./vendor/pdf/cmaps/"),cMapPacked:true,standardFontDataUrl:url("./vendor/pdf/standard_fonts/"),wasmUrl:url("./vendor/pdf/wasm/"),enableXfa:false,stopAtErrors:true,useWorkerFetch:false,disableFontFace:true});try{const doc=await task.promise;if(doc.numPages>MAX_PAGES)throw Error("Limite 20 pagine");for(let i=1;i<=doc.numPages;i++){status("Pagina "+i+"/"+doc.numPages);const page=await doc.getPage(i),text=pdfText((await page.getTextContent()).items);if(!$("force").checked&&text.replace(/\s/g,"").length>=35)results.push({page:i,text,method:"Testo PDF"});else{const v=page.getViewport({scale:2.5}),[w,h]=dimensions(v.width,v.height),viewport=page.getViewport({scale:2.5*Math.min(w/v.width,h/v.height)}),canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);try{await page.render({canvas,canvasContext:canvas.getContext("2d"),viewport}).promise;results.push({page:i,...await recognize(canvas)})}finally{canvas.width=canvas.height=0}}page.cleanup()}}finally{await task.destroy()}}
 else{const bitmap=await createImageBitmap(new Blob([bytes],{type:kind})),canvas=document.createElement("canvas");try{[canvas.width,canvas.height]=dimensions(bitmap.width,bitmap.height);canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);results.push({page:1,...await recognize(canvas)})}finally{bitmap.close();canvas.width=canvas.height=0}}
 return results;
}
$("file").onchange=()=>{status("Documento selezionato. Avvia la lettura.");$("review").checked=false;$("output").value="";$("pages").replaceChildren();lock(false)};
$("clear").onclick=reset;$("clearBottom").onclick=()=>$("clear").click();window.addEventListener("pagehide",()=>{if(!busy)reset()});window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});$("output").oninput=()=>$("review").checked=false;$("review").onchange=()=>{if(!$("output").value.trim())$("review").checked=false};
$("read").onclick=async()=>{if(busy||!$("file").files[0])return;lock(true);status("Lettura in corso…");$("review").checked=false;$("output").value="";$("pages").replaceChildren();try{const r=await extract($("file").files[0]);$("output").value=r.map(x=>"--- PAGINA "+x.page+" ---\n"+x.text).join("\n\n");for(const x of r){const p=document.createElement("p");p.textContent="Pagina "+x.page+" · "+x.method+(x.confidence===undefined?"":" · confidenza "+x.confidence+"%");$("pages").append(p)}status("Lettura completata. Verifica manuale necessaria.")}catch(e){status("Lettura non completata: "+e.message);$("output").value="";$("pages").replaceChildren()}finally{if(worker){try{await worker.terminate()}catch{}worker=null}lock(false)}};
$("lookup").onclick=()=>{const r=lookup(catalog,$("code").value);$("result").textContent=r?[r.code,r.description,r.unit,new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"}).format(r.price_cents/100),r.source_sheet+" riga "+r.source_row].join("\n"):"Nessuna voce verificabile."};
status("Seleziona un documento di prova.");try{const r=await fetch("./data/sicilia.json",{cache:"no-store"});if(!r.ok)throw Error();catalog=await r.json();const ok=usable(catalog);$("catalogStatus").textContent=ok?"Catalogo approvato e vigente":"Catalogo non approvato o fuori validità: confronti bloccati.";$("code").disabled=$("lookup").disabled=!ok}catch{$("catalogStatus").textContent="Catalogo non disponibile: confronti bloccati."}

initAnalysis();
