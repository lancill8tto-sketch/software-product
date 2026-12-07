import {verifyDiagnosticSignature} from "./paddle.mjs";
import {legalOffer} from "./legal.mjs";
import {sourceOffer,acceptSource} from "./service.mjs";
import {analyseQuote} from "../demo/comparison.mjs";
import {localDate} from "../demo/core.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const cookie="__Host-po_session";
const session=req=>{const matches=String(req.headers.cookie||"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(cookie+"="));return matches.length===1?matches[0].slice(cookie.length+1):null};
const cookieValue=(v,age)=>cookie+"="+v+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
async function body(req,limit){
 const ct=req.headers["content-type"]||"";must(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(ct),"JSON required");
 const declared=Number(req.headers["content-length"]||0);must(Number.isFinite(declared)&&declared>=0&&declared<=limit,"Body too large");
 const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>limit)throw Error("Body too large");chunks.push(chunk)}
 return Buffer.concat(chunks);
}
const obj=b=>{const r=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));must(r&&typeof r==="object"&&!Array.isArray(r),"Invalid JSON");return r};
const fields=(b,allowed)=>must(Object.keys(b).every(k=>allowed.includes(k)),"Unknown fields");
const preview=r=>({count:r.comparisons.length,matched:r.matched,countCoverage:r.countCoverage,valueCoverage:r.valueCoverage,eligible:r.eligible,reason:r.reason,amountCents:1500,currency:"EUR"});
export function handler({identity,analyses,commerce,origin,enabled=false,durableWebhook=false,diagnosticSecret=null,publicOrigin=null,legalBundle=null,clock=Date.now}){
 const u=new URL(origin);must(u.protocol==="https:"&&u.origin===origin,"HTTPS origin required");
 return async(req,res)=>{
  res.setHeader("Cache-Control","no-store");res.setHeader("Pragma","no-cache");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'");
  const json=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.end(JSON.stringify(data))};
  const requestOrigin=req.headers.origin;
  const allowed=requestOrigin===origin||(publicOrigin&&requestOrigin===publicOrigin);
  // Only the two exact HTTPS origins may read responses. Never use wildcard or reflect arbitrary origins.
  if(allowed){res.setHeader("Access-Control-Allow-Origin",requestOrigin);res.setHeader("Access-Control-Allow-Credentials","true");res.setHeader("Vary","Origin")}
  if(req.method==="GET"&&req.url==="/api/status")return json(200,{service:"PREVENTIVO OK",salesEnabled:enabled===true,amountCents:1500,currency:"EUR"});
  // Permanent webhook address: while closed, authenticate only, no ledger, provider, email or PDF.
  if(!enabled&&diagnosticSecret&&req.method==="POST"&&req.url==="/api/paddle/webhook"){
   try{const raw=await body(req,1024*1024);const e=verifyDiagnosticSignature(raw,req.headers["paddle-signature"],diagnosticSecret,clock());must(["transaction.completed","adjustment.created","adjustment.updated"].includes(e.event_type),"Unsupported event");console.log("PASS - WEBHOOK FIRMA VALIDA - VENDITE BLOCCATE - "+e.event_type);return json(200,{received:true,commercialProcessing:false})}
   catch(e){const safe=new Map([["Invalid webhook body","CORPO NON VALIDO"],["Missing webhook authentication","FIRMA ASSENTE O CHIAVE NON CONFIGURATA"],["Invalid signature header","FORMATO FIRMA NON VALIDO"],["Expired webhook signature","ORARIO FUORI TOLLERANZA"],["Invalid signature","FIRMA NON CORRISPONDENTE ALLA CHIAVE"],["Invalid webhook event","FORMATO EVENTO NON VALIDO"],["Unsupported event","EVENTO NON PREVISTO"],["JSON required","CONTENT-TYPE NON VALIDO"],["Body too large","CORPO TROPPO GRANDE"]]);console.warn("FAIL - WEBHOOK - "+(safe.get(e?.message)||"FORMATO RICHIESTA NON VALIDO"));return json(400,{error:"Notifica non valida"})}
  }
  if(!enabled)return json(503,{error:"Servizio non attivo"});
  if(req.method==="GET"&&req.url==="/api/legal"){return legalBundle?json(200,legalBundle):json(503,{error:"Documenti non disponibili"})}
  if(req.method==="OPTIONS"&&allowed&&req.url.startsWith("/api/")&&req.url!=="/api/paddle/webhook"){res.setHeader("Access-Control-Allow-Methods","POST, GET, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type");res.statusCode=204;return res.end()}
  if(req.method!=="POST"||req.url.includes("?"))return json(405,{error:"Metodo non ammesso"});
  const now=clock(),ip=req.socket.remoteAddress||"unknown";
  try{
   if(req.url==="/api/paddle/webhook"){const raw=await body(req,1024*1024);if(durableWebhook)commerce.queueWebhook(raw,req.headers["paddle-signature"],now);else await commerce.webhook(raw,req.headers["paddle-signature"],now);return json(200,{received:true})}
   must(allowed&&req.headers["sec-fetch-site"]!=="cross-site","Origin rejected");
   const b=obj(await body(req,512*1024));
   if(req.url==="/api/email/request"){fields(b,["email"]);const challenge=await identity.request(b.email,ip,now);return json(200,{challenge})}
   if(req.url==="/api/email/verify"){fields(b,["challenge","code"]);const s=identity.verify(b.challenge,b.code,ip,now);identity.logout(session(req));res.setHeader("Set-Cookie",cookieValue(s,86400));return json(200,{verified:true})}
   const auth=identity.auth(session(req),now);
   if(req.url==="/api/logout"){fields(b,[]);identity.logout(session(req));res.setHeader("Set-Cookie",cookieValue("",0));return json(200,{ok:true})}
   if(req.url==="/api/analysis"){const {a,preview:r}=await analyses.create(b,auth,now),source=sourceOffer(a,auth,now);return json(200,{analysisId:a.id,source,legal:legalBundle?legalOffer(legalBundle,a,auth,source,now):null,preview:preview(r)})}
   if(req.url==="/api/source/accept"){fields(b,["analysisId","offerId","accepted"]);const a=await analyses.get(b.analysisId,auth,now);a.sourceReceipt=acceptSource(a,auth,b,now);const r=analyseQuote({lines:a.lines,declaredTotal:a.declaredTotal,catalog:a.catalog,territory:a.record.name,acknowledged:true,date:localDate(new Date(now))});return json(200,{accepted:true,preview:preview(r)})}
   if(req.url==="/api/checkout"){fields(b,["analysisId","legalOfferId","acceptedTerms","acknowledgedPrivacy"]);const o=await commerce.checkout(b.analysisId,auth,now,b);analyses.forget(b.analysisId);return json(200,o)}
   if(req.url==="/api/order"){fields(b,["orderId"]);const o=commerce.ledger.read(b.orderId);must(o?.ownerId===auth.ownerId&&o.contactHash===auth.contactHash,"Order unavailable");return json(200,{state:o.state})}
   if(req.url==="/api/support/request"){fields(b,["orderId","kind"]);return json(200,commerce.requestSupport(b.orderId,auth,b.kind,now))}
   if(req.url==="/api/support/status"){fields(b,["orderId"]);return json(200,{cases:commerce.supportStatus(b.orderId,auth)})}
   if(req.url==="/api/download/token"){fields(b,["orderId","recover"]);must(b.recover===undefined||typeof b.recover==="boolean","Invalid recovery request");const token=await commerce.issue(b.orderId,auth,now,b.recover===true);return json(200,{token})}
   if(req.url==="/api/download"){fields(b,["orderId","token"]);const pdf=await commerce.redeem(b.orderId,auth,b.token,now);res.statusCode=200;res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",'attachment; filename="PREVENTIVO-OK.pdf"');res.setHeader("Content-Length",pdf.length);return res.end(pdf)}
   return json(404,{error:"Non disponibile"});
  }catch{if(!res.headersSent&&!res.destroyed)json(req.url==="/api/paddle/webhook"?400:403,{error:"Richiesta non consentita o non completata"});else if(!res.writableEnded)res.end()}
 };
}
