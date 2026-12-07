"use strict";
const ticketExports=(function makeExports(){
 const utf8=s=>new TextEncoder().encode(s);
 const concat=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length;}return out;};
 const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 function crc32(bytes){let crc=-1;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
 function zip(entries){
  const parts=[],central=[];let offset=0,centralSize=0;
  for(const [name,value] of entries){
   const n=utf8(name),data=typeof value==="string"?utf8(value):value,crc=crc32(data);
   const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);
   const c=new Uint8Array(46+n.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);c.set(n,46);
   parts.push(h,data);central.push(c);offset+=h.length+data.length;centralSize+=c.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return concat([...parts,...central,end]);
 }
 function docx(lines){
  return zip([
   ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
   ["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
   ["word/document.xml",'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map((s,i)=>'<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:rPr>'+(i<2?'<w:b/><w:color w:val="143A60"/><w:sz w:val="'+(i===0?36:24)+'"/>':'<w:sz w:val="22"/>')+'</w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>').join("")+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>']
  ]);
 }
 const cp={"\u20ac":128,"\u201a":130,"\u0192":131,"\u201e":132,"\u2026":133,"\u2020":134,"\u2021":135,"\u02c6":136,"\u2030":137,"\u0160":138,"\u2039":139,"\u0152":140,"\u017d":142,"\u2018":145,"\u2019":146,"\u201c":147,"\u201d":148,"\u2022":149,"\u2013":150,"\u2014":151,"\u02dc":152,"\u2122":153,"\u0161":154,"\u203a":155,"\u0153":156,"\u017e":158,"\u0178":159};
 function pdfEscape(s){let out="";for(const ch of s){const c=ch.codePointAt(0);if(c>=32&&c<=126)out+=(ch==="("||ch===")"||ch==="\\"?"\\":"")+ch;else{const v=cp[ch]??(c>=160&&c<=255?c:63);out+="\\"+v.toString(8).padStart(3,"0");}}return out;}
 function wrap(s,max=74){const words=String(s).replace(/\s+/g," ").trim().split(" "),result=[];let line="";for(let word of words){if(!word)continue;if(line&&line.length+1+word.length>max){result.push(line);line="";}while(word.length>max){result.push(word.slice(0,max));word=word.slice(max);}if(word)line+=(line?" ":"")+word;}if(line||!result.length)result.push(line);return result;}
 function pdf(lines){
  const all=lines.flatMap((s,i)=>[...wrap(s),...(i<2?[""]:[])]),pages=[];for(let i=0;i<all.length;i+=47)pages.push(all.slice(i,i+47));
  if(!pages.length)pages.push([""]);
  const objects=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"];
  const kids=[];
  pages.forEach((ls,i)=>{
   const pageId=objects.length,streamId=pageId+1;kids.push(pageId+" 0 R");
   const body="BT /F1 10.5 Tf 14 TL 48 774 Td ("+pdfEscape("TICKET OK - FACSIMILE / Pagina "+(i+1)+" di "+pages.length)+") Tj T* T* "+ls.map(x=>"("+pdfEscape(x)+") Tj T*").join("\n")+" ET\n";
   objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents "+streamId+" 0 R >>","<< /Length "+body.length+" >>\nstream\n"+body+"endstream");
  });
  objects[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+kids.join(" ")+"] >>";
  let out="%PDF-1.4\n",offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objects[i]+"\nendobj\n";}
  const xref=out.length;out+="xref\n0 "+objects.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
  return utf8(out);
 }
 return {docx,pdf,zip,crc32};
})();
