let unzipSync;
const MAX_UNPACK=60*1024*1024,MAX_ENTRIES=1000;
function preflight(bytes){
 let n=0,total=0;
 unzipSync(bytes,{filter(info){n++;total+=info.originalSize;if(n>MAX_ENTRIES||!Number.isSafeInteger(total)||total>MAX_UNPACK||info.originalSize>20*1024*1024)throw Error("Archivio troppo grande o complesso");if(/(^|\/)\.\.(\/|$)/.test(info.name)||info.name.startsWith("/"))throw Error("Percorso archivio non valido");return false}});
}
self.onmessage=async e=>{
 try{
  const {buffer,ext}=e.data,bytes=new Uint8Array(buffer);({unzipSync}=await import("./vendor/office/fflate.mjs"));
  if(ext==="docx"){
   preflight(bytes);
   const archive=unzipSync(bytes,{filter:i=>i.name==="word/document.xml"});
   const xml=archive["word/document.xml"];if(!xml||xml.length>8*1024*1024)throw Error("DOCX non valido o troppo esteso");
   self.postMessage({xml:new TextDecoder("utf-8",{fatal:true}).decode(xml)});return;
  }
  if(ext==="xls"){
   if(![208,207,17,224,161,177,26,225].every((v,i)=>bytes[i]===v))throw Error("XLS non valido");
  }else{
   if(bytes[0]!==80||bytes[1]!==75)throw Error("Archivio foglio elettronico non valido");
   preflight(bytes);
  }
  // Imported after ZIP preflight; classic standalone library exposes global XLSX in worker.
  importScripts("./vendor/office/xlsx.full.min.js");
  const X=self.XLSX;
  if(!X)throw Error("Libreria fogli non inizializzata");
  const wb=X.read(bytes,{type:"array",sheetRows:1501,cellFormula:true,cellHTML:false,bookVBA:false,cellStyles:false,dense:false});
  if(wb.SheetNames.length>20)throw Error("Massimo 20 fogli");
  const tables=[];let cells=0,formulaCount=0;
  for(const name of wb.SheetNames){
   const sh=wb.Sheets[name];if(!sh||!sh["!ref"])continue;
   const range=X.utils.decode_range(sh["!ref"]),full=sh["!fullref"]?X.utils.decode_range(sh["!fullref"]):range;
   if(full.e.r-full.s.r+1>1500||range.e.c-range.s.c+1>80)throw Error("Foglio troppo grande: massimo 1500 righe e 80 colonne");
   cells+=(range.e.r-range.s.r+1)*(range.e.c-range.s.c+1);if(cells>30000)throw Error("Troppo grande: massimo 30000 celle");
   const rows=[];
   for(let r=range.s.r;r<=range.e.r;r++){const row=[];for(let c=range.s.c;c<=range.e.c;c++){
    const cell=sh[X.utils.encode_cell({r,c})];if(cell?.f){formulaCount++;row.push("");continue}
    const v=cell?.v;if(cell?.t==="e"||v==null)row.push("");else row.push(String(v).slice(0,10000));
   }rows.push(row)}
   tables.push({label:"Foglio "+name,rows});
  }
  self.postMessage({tables,notes:formulaCount?[formulaCount+" celle formula non calcolate: verifica manuale obbligatoria."]:[]});
 }catch(err){self.postMessage({error:String(err.message||err)})}
};
