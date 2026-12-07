"use strict";
const ticketCore=(function ticketDemoCore(){
  const categories={
    first:{label:"Prima visita specialistica",fields:["priority","booking","appointment"],group:"outpatient"},
    followup:{label:"Visita di controllo",fields:["booking","appointment","followup"],group:"outpatient"},
    diagnostic:{label:"Esame diagnostico",fields:["priority","booking","appointment"],group:"outpatient"},
    surgery:{label:"Intervento chirurgico",fields:["surgical","listing","appointment"],group:"hospital"},
    hospital:{label:"Ricovero programmato",fields:["surgical","listing","appointment"],group:"hospital"},
    rehab:{label:"Riabilitazione",fields:["request","appointment"],group:"territory"},
    home:{label:"Assistenza domiciliare",fields:["request","appointment"],group:"territory"},
    dental:{label:"Prestazione odontoiatrica SSN",fields:["request","appointment","access"],group:"territory"},
    accredited:{label:"Prestazione in struttura convenzionata",fields:["request","appointment","access"],group:"territory"},
    fee:{label:"Ticket ed esenzioni",fields:["fee","exemption"],group:"fee"},
    other:{label:"Altra prestazione",fields:["request"],group:"other"}
  };
  const territories=["Abruzzo","Basilicata","Calabria","Campania","Emilia-Romagna","Friuli Venezia Giulia","Lazio","Liguria","Lombardia","Marche","Molise","Piemonte","Puglia","Sardegna","Sicilia","Toscana","Umbria","Valle d’Aosta","Veneto","Provincia autonoma di Bolzano","Provincia autonoma di Trento"];
  const fields={
    ssn:{label:"Prestazione in regime SSN (fittizio)",options:["Sì","No","Non noto"]},
    firstAccess:{label:"Primo accesso documentato",options:["Sì","No","Non noto"]},
    noExceptions:{label:"Nessuna variazione di priorità, rinuncia a offerte o altra eccezione nota",options:["Sì","No","Non noto"]},
    authority:{label:"Azienda sanitaria (esempio)",options:["ASP Palermo","Altra azienda"]},
    priority:{label:"Classe di priorità già prescritta",options:["U","B","D","P","Non nota"]},
    surgical:{label:"Classe di priorità chirurgica già attribuita",options:["A","B","C","D","Non nota"]},
    booking:{label:"Data richiesta di prenotazione (esempio)",type:"date"},
    appointment:{label:"Data appuntamento (esempio)",type:"date"},
    listing:{label:"Data inserimento in lista (esempio)",type:"date"},
    request:{label:"Data richiesta (esempio)",type:"date"},
    followup:{label:"Intervallo indicato dal medico",options:["Documentato","Non documentato","Non noto"]},
    access:{label:"Condizioni di accesso documentate",options:["Sì","No","Non noto"]},
    fee:{label:"Importo ticket fittizio (€)",type:"number"},
    exemption:{label:"Esenzione documentata",options:["Sì","No","Non noto"]}
  };
  function parseDate(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;}
  function requiredFields(c){return [...c.fields,"ssn",...(c.group==="outpatient"?["firstAccess"]:[]),"noExceptions","authority"];}
  function analyse(input){
    const c=Object.hasOwn(categories,input.category)?categories[input.category]:null;
    const missing=[];
    if(!territories.includes(input.region))missing.push("Territorio");
    if(!c)missing.push("Prestazione");
    if(c)for(const k of requiredFields(c)){
      const f=fields[k],v=input[k];
      const ok=f.options?f.options.includes(v):f.type==="date"?parseDate(v)!==null:f.type==="number"?typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100000:false;
      if(!ok)missing.push(f.label);
    }
    const start=c&&["booking","listing","request"].find(k=>c.fields.includes(k));
    let days=null;
    if(start&&c.fields.includes("appointment")){
      const a=parseDate(input[start]),b=parseDate(input.appointment);
      if(a!==null&&b!==null){if(b<a)missing.push("Cronologia delle date non valida");else days=(b-a)/86400000;}
    }
    return {complete:missing.length===0,missing,days,paymentAllowed:false,status:"Non verificabile: repertorio territoriale e integrazione commerciale non attivi",label:c?.label||"Prestazione non selezionata"};
  }
  function exampleReport(){
    return ["TICKET OK — MYTICS Solution","FACSIMILE GRATUITO — DATI INVENTATI — NON UTILIZZARE PER UN RECLAMO","Territorio illustrativo: Sicilia","Prestazione illustrativa: prima visita specialistica, priorità B già attribuita","Richiesta: 07/12/2026; appuntamento: 25/01/2027","Attesa aritmetica: 49 giorni. Riferimento ipotetico: 10 giorni. Differenza illustrativa: 39 giorni.","Esito: esempio di possibile incongruenza, non accertamento giuridico. Nessuna norma territoriale applicata in questo facsimile.","Verifiche previste: decorrenza, primo accesso, priorità, eventuali offerte alternative e percorso di tutela.","Contatti: il dossier effettivo conterrà soltanto recapiti ufficiali verificati per la specifica azienda sanitaria.","Comunicazioni: bozze distinte per competenza, revisionabili dal cittadino.","Nessun dato sanitario reale è stato elaborato. Nessun acquisto effettuato."];
  }
  return {categories,territories,fields,analyse,exampleReport,requiredFields};
})();

(function(){
  const $=id=>document.getElementById(id);
  const form=$("ticket-demo-form"),category=$("ticket-category"),region=$("ticket-region"),dynamic=$("ticket-dynamic"),result=$("ticket-demo-result");
  if(!form||!category||!region||!dynamic||!result)return;
  function option(select,value,label){const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);}
  ticketCore.territories.forEach(x=>option(region,x,x));
  Object.entries(ticketCore.categories).forEach(([k,v])=>option(category,k,v.label));
  function render(){
    dynamic.replaceChildren();result.textContent="";
    const c=ticketCore.categories[category.value];if(!c)return;
    for(const k of ticketCore.requiredFields(c)){
      const f=ticketCore.fields[k],label=document.createElement("label");
      label.textContent=f.label;
      const el=document.createElement(f.options?"select":"input");
      el.name=k;el.required=true;
      if(f.options){option(el,"","Seleziona");f.options.forEach(x=>option(el,x,x));}
      else{el.type=f.type;if(f.type==="number"){el.min="0";el.max="100000";el.step="0.01";}}
      el.autocomplete="off";label.append(el);dynamic.append(label);
    }
  }
  category.addEventListener("change",()=>{render();renderReport(ticketCore.exampleReport());});region.addEventListener("change",()=>{result.textContent="";renderReport(ticketCore.exampleReport());});
  form.addEventListener("input",()=>{result.textContent="";renderReport(ticketCore.exampleReport());});
  form.addEventListener("submit",e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(form));const a=ticketCore.analyse(data);
    if(!a.complete){result.textContent="Dati mancanti o non validi: "+a.missing.join("; ")+". Nessun pagamento consentito.";renderReport(ticketCore.exampleReport());return;}const rule=ticketRules.assess(data);result.textContent="Campi della simulazione completi. "+(a.days!==null?"Intervallo aritmetico: "+a.days+" giorni. ":"")+rule.status+". "+rule.reason+" "+rule.regionalStatus+". Nessun pagamento consentito.";renderReport(ticketRules.report(data,rule));
  });
  form.addEventListener("reset",()=>{dynamic.replaceChildren();result.textContent="";renderReport(ticketCore.exampleReport());});
  $("ticket-example").addEventListener("click",()=>{
    region.value="Sicilia";category.value="first";render();
    for(const [k,v] of Object.entries({priority:"B",booking:"2026-12-07",appointment:"2027-01-25",ssn:"Sì",firstAccess:"Sì",noExceptions:"Sì",authority:"ASP Palermo"}))form.elements.namedItem(k).value=v;
    form.requestSubmit();
  });
  let lines=[];
  const report=$("ticket-sample-report");function renderReport(next){lines=next;report.replaceChildren();lines.forEach((s,i)=>{const p=document.createElement(i===0?"h3":"p");p.textContent=s;report.append(p);});}renderReport(ticketCore.exampleReport());
  $("ticket-print").addEventListener("click",()=>window.print());
  // Minimal standards-based OOXML package, stored ZIP entries, no dependencies.
  const encoder=new TextEncoder();
  const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  function crc32(bytes){let crc=-1;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
  function zip(entries){
    const parts=[],central=[];let offset=0,centralSize=0;
    for(const [name,value] of entries){
      const n=encoder.encode(name),data=encoder.encode(value),crc=crc32(data);
      const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);
      const c=new Uint8Array(46+n.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);c.set(n,46);
      parts.push(h,data);central.push(c);offset+=h.length+data.length;centralSize+=c.length;
    }
    const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  }
  $("ticket-word").addEventListener("click",()=>{
    const blob=zip([
      ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ["word/document.xml",'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map(s=>'<w:p><w:r><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>').join("")+'<w:sectPr/></w:body></w:document>']
    ]);
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="TICKET_OK_FACSIMILE.docx";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
})();
