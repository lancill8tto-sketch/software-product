import {textTables,proposals,textMetadata} from "./import-core.mjs";
export const officeExtensions=new Set(["xls","xlsx","ods","docx","csv","txt"]);
function workerRead(buffer,ext,signal){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL("./office-worker.mjs",import.meta.url));
  const stop=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);w.terminate()};
  const cancel=()=>{stop();reject(new DOMException('Lettura annullata','AbortError'))};
  const timer=setTimeout(()=>{stop();reject(Error("Limite tempo lettura documento superato"))},20000);
  w.onmessage=e=>{stop();if(e.data.error)reject(Error(e.data.error));else resolve(e.data)};
  w.onerror=()=>{stop();reject(Error("Errore lettura documento"))};
  if(signal?.aborted){cancel();return}signal?.addEventListener('abort',cancel,{once:true});
  w.postMessage({buffer,ext},[buffer]);
 });
}
function word(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("XML con dichiarazioni non consentite");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.getElementsByTagName("parsererror").length)throw Error("DOCX non leggibile");
 const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
 const get=(e,tag)=>[...e.getElementsByTagNameNS(ns,tag)];
 const text=e=>get(e,"t").map(x=>x.textContent).join("");
 const tables=get(doc,"tbl").map((tbl,i)=>({label:"Tabella Word "+(i+1),rows:[...tbl.children].filter(x=>x.localName==="tr").map(tr=>[...tr.children].filter(x=>x.localName==="tc").map(text))}));
 if(tables.length>20||tables.some(t=>t.rows.length>1500||t.rows.some(r=>r.length>80)))throw Error("Tabelle Word troppo grandi");
 return {tables,text:get(doc,"p").map(text).join("\n"),notes:[]};
}
export async function readOffice(file,ext,signal){
 let result;
 if(ext==="csv"||ext==="txt"){
  const b=await file.arrayBuffer();let text;
  if(new Uint8Array(b).some(x=>x===0))throw Error("Testo binario o codifica non supportata: salva come UTF-8");
  try{text=new TextDecoder("utf-8",{fatal:true}).decode(b)}catch{ text=new TextDecoder("windows-1252").decode(b)}
  if(text.length>500000)throw Error("Testo troppo esteso");result={text,tables:textTables(text,"File "+ext.toUpperCase()),notes:[]};
 }else{
  const r=await workerRead(await file.arrayBuffer(),ext,signal);
  if(ext==="docx")result=word(r.xml);
  else result={tables:r.tables,notes:r.notes,text:r.tables.map(t=>t.label+"\n"+t.rows.map(row=>row.join("\t")).join("\n")).join("\n\n")};
 }
 if(result.text.length>500000)throw Error("Testo estratto troppo esteso");
 const tables=result.tables.length?result.tables:textTables(result.text);
 return {...result,proposal:proposals(tables),metadata:textMetadata(result.text)};
}
