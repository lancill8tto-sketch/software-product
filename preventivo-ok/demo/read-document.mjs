import {officeExtensions,readOffice} from "./office.mjs";
import {classify,dimensions,MAX_BYTES,MAX_PAGES,pdfText} from "./core.mjs";
import {proposals,textTables,textMetadata,pdfTableText} from "./import-core.mjs";
const url=p=>new URL(p,import.meta.url).href;
const abort=()=>new DOMException("Lettura annullata","AbortError");
function check(signal){if(signal?.aborted)throw abort()}
let ocrScript;
function loadOCR(){
 if(globalThis.Tesseract)return Promise.resolve();
 if(!ocrScript)ocrScript=new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src=url("./vendor/ocr/tesseract.min.js");
  s.onload=()=>resolve();s.onerror=()=>{s.remove();ocrScript=null;reject(Error("Motore OCR locale non disponibile"))};
  document.head.append(s);
 });
 return ocrScript;
}
function cancellable(promise,signal){
 if(!signal)return promise;
 return new Promise((resolve,reject)=>{
  const cancel=()=>{signal.removeEventListener("abort",cancel);reject(abort())};
  if(signal.aborted){cancel();return}signal.addEventListener("abort",cancel,{once:true});
  Promise.resolve(promise).then(v=>{signal.removeEventListener("abort",cancel);resolve(v)},e=>{signal.removeEventListener("abort",cancel);reject(e)});
 });
}
export async function readDocument(file,{forceOCR=false,signal,progress=()=>{}}={}){
 check(signal);
 if(!file?.size||file.size>MAX_BYTES)throw Error("File vuoto o superiore a 20 MB");
 const ext=file.name.split(".").pop().toLowerCase();
 if(!/^(pdf|png|jpg|jpeg|webp|xls|xlsx|ods|docx|csv|txt)$/.test(ext))throw Error("Formato non supportato");
 if(officeExtensions.has(ext)){
  const r=await readOffice(file,ext,signal);check(signal);
  return {text:r.text,proposal:r.proposal,metadata:r.metadata,notes:r.notes,methods:[ext.toUpperCase()+" · lettura locale"]};
 }
 const bytes=new Uint8Array(await file.arrayBuffer());check(signal);
 const kind=classify(bytes),results=[];
 const expected={pdf:"pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp"};
 if(kind!==expected[ext])throw Error("Estensione e contenuto del file non corrispondono");
 let worker=null,task=null;
 const stop=()=>{if(task)void task.destroy().catch(()=>{});if(worker)void worker.terminate().catch(()=>{})};
 signal?.addEventListener("abort",stop,{once:true});
 async function recognize(canvas){
  check(signal);
  if(!worker){
   await cancellable(loadOCR(),signal);check(signal);
   const p=globalThis.Tesseract.createWorker("ita",1,{workerPath:url("./vendor/ocr/worker.min.js"),corePath:url("./vendor/ocr/core/"),langPath:url("./vendor/ocr/lang"),workerBlobURL:false,cacheMethod:"none",logger:m=>{if(m.status==="recognizing text"&&!signal?.aborted)progress("OCR locale "+Math.round(m.progress*100)+"%")}});
   p.then(w=>{if(signal?.aborted)void w.terminate().catch(()=>{})},()=>{});
   worker=await cancellable(p,signal);
  }
  const {data}=await cancellable(worker.recognize(canvas),signal);check(signal);
  return {text:data.text.trim(),method:"OCR · confidenza "+Math.round(data.confidence)+"%"};
 }
 try{
  if(kind==="pdf"){
   const pdf=await cancellable(import("./vendor/pdf/pdf.mjs"),signal);check(signal);
   pdf.GlobalWorkerOptions.workerSrc=url("./vendor/pdf/pdf.worker.mjs");
   task=pdf.getDocument({data:bytes,isEvalSupported:false,cMapUrl:url("./vendor/pdf/cmaps/"),cMapPacked:true,standardFontDataUrl:url("./vendor/pdf/standard_fonts/"),wasmUrl:url("./vendor/pdf/wasm/"),enableXfa:false,stopAtErrors:true,useWorkerFetch:false,disableFontFace:true});
   const doc=await cancellable(task.promise,signal);
   if(doc.numPages>MAX_PAGES)throw Error("Limite 20 pagine PDF");
   for(let i=1;i<=doc.numPages;i++){
    check(signal);progress("Pagina "+i+"/"+doc.numPages);
    const page=await cancellable(doc.getPage(i),signal);
    try{
     const items=(await cancellable(page.getTextContent(),signal)).items,text=pdfText(items);
     if(!forceOCR&&text.replace(/\s/g,"").length>=35)results.push({text,tableText:pdfTableText(items),method:"Testo PDF"});
     else{
      const v=page.getViewport({scale:2.5}),[w,h]=dimensions(v.width,v.height),viewport=page.getViewport({scale:2.5*Math.min(w/v.width,h/v.height)}),canvas=document.createElement("canvas");
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      const rendering=page.render({canvas,canvasContext:canvas.getContext("2d"),viewport});
      const cancelRender=()=>rendering.cancel();signal?.addEventListener("abort",cancelRender,{once:true});
      try{await cancellable(rendering.promise,signal);results.push(await recognize(canvas))}
      finally{signal?.removeEventListener("abort",cancelRender);canvas.width=canvas.height=0}
     }
    }finally{page.cleanup()}
   }
  }else{
   const bitmap=await createImageBitmap(new Blob([bytes],{type:kind})),canvas=document.createElement("canvas");
   try{check(signal);[canvas.width,canvas.height]=dimensions(bitmap.width,bitmap.height);canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);results.push(await recognize(canvas))}
   finally{bitmap.close();canvas.width=canvas.height=0}
  }
  const text=results.map(x=>x.text).join("\n\n");check(signal);
  if(text.length>500000)throw Error("Testo estratto troppo esteso");
  return {text,proposal:proposals(results.flatMap((x,i)=>textTables(x.tableText||x.text,"Pagina "+(i+1)))),metadata:textMetadata(text),notes:[],methods:results.map((x,i)=>"Pagina "+(i+1)+": "+x.method)};
 }finally{
  signal?.removeEventListener("abort",stop);
  if(task)try{await task.destroy()}catch{}
  if(worker)try{await worker.terminate()}catch{}
 }
}
