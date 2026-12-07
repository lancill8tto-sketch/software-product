import {readFile,realpath,mkdir} from "node:fs/promises";
import {resolve,relative,isAbsolute,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createServer} from "node:http";
import {Ledger} from "./ledger.mjs";
import {releaseApproved} from "./release-gate.mjs";
import {loadLegalBundle} from "./legal.mjs";
import {Identity,brevoLive,brevoReceipt,checkBrevo} from "./identity.mjs";
import {Analyses,trustedCatalog} from "./analyses.mjs";
import {Commerce} from "./service.mjs";
import {liveAdapter,configCheck} from "./paddle.mjs";
import {handler} from "./http.mjs";
import {Operations} from "./operations.mjs";
import {renderPdf} from "../demo/reporting/render-pdf.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const root=resolve(fileURLToPath(new URL("../../",import.meta.url)));
const outside=(dir)=>{const rel=relative(root,dir);return rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))||isAbsolute(rel)};
const key=v=>{must(typeof v==="string"&&/^[a-f0-9]{64}$/i.test(v),"Missing 32-byte key");return Buffer.from(v,"hex")};
const release=JSON.parse(await readFile(new URL("./release-policy.json",import.meta.url),"utf8"));
export function settings(e){
 must(e.PO_MODE==="live"&&e.PO_CONFIRM==="LIVE_CONFIGURATION_ONLY","Explicit production configuration required");
 const approved=releaseApproved(release);
 const open=approved&&e.PO_ENABLE_SALES==="YES";must(e.PO_ENABLE_SALES===undefined||e.PO_ENABLE_SALES==="NO"||open,"Release not approved");
 const u=new URL(e.PO_ORIGIN);must(u.protocol==="https:"&&u.origin===e.PO_ORIGIN,"HTTPS origin required");
 must(/^live_[A-Za-z0-9_]+$/.test(e.PO_PADDLE_CLIENT_TOKEN||""),"LIVE client-side token required");
 const config={mode:"live",checkout_enabled:open,delivery_enabled:open,release_approved:open,currency:"EUR",gross_cents:1500,billing:"one_time",price_id:e.PO_PADDLE_PRICE_ID,product_id:e.PO_PADDLE_PRODUCT_ID};configCheck(config);
 const port=Number(e.PO_PORT||8788);must(Number.isInteger(port)&&port>=1024&&port<=65535,"Invalid loopback port");
 must(/^pdl_live_apikey_[a-z\d]{26}_[a-zA-Z\d]{22}_[a-zA-Z\d]{3}$/.test(e.PO_PADDLE_API_KEY||"")&&typeof e.PO_PADDLE_WEBHOOK_SECRET==="string"&&e.PO_PADDLE_WEBHOOK_SECRET.length>=16,"Missing LIVE credentials");
 const identityKey=key(e.PO_IDENTITY_KEY),ledgerKey=key(e.PO_LEDGER_KEY);must(!identityKey.equals(ledgerKey),"Independent keys required");
 must(e.PO_PRIVATE_DIR&&isAbsolute(e.PO_PRIVATE_DIR),"Private absolute directory required");
 must(typeof e.PO_BREVO_API_KEY==="string"&&e.PO_BREVO_API_KEY.length>16&&e.PO_BREVO_SENDER,"Brevo configuration required");
 return {config,port,origin:u.origin,privateDir:resolve(e.PO_PRIVATE_DIR),identityKey,ledgerKey,clientToken:e.PO_PADDLE_CLIENT_TOKEN,apiKey:e.PO_PADDLE_API_KEY,webhookSecret:e.PO_PADDLE_WEBHOOK_SECRET,brevo:{apiKey:e.PO_BREVO_API_KEY,sender:e.PO_BREVO_SENDER,enabled:open}};
}
export async function compose({config,origin,clientToken,dbPath,ledgerKey,identityKey,send,provider,loadCatalog,render,webhookSecret,legalBundle=null,sendReceipt=null,clock=Date.now}){
 const ledger=new Ledger(dbPath,ledgerKey);
 const identity=new Identity({key:identityKey,send}),analyses=new Analyses({loadCatalog});
 const commerce=new Commerce({config,ledger,provider,render,getAnalysis:(id,a,now)=>analyses.get(id,a,now),webhookSecret,legalBundle});
 const open=config.checkout_enabled===true&&(config.mode!=="live"||config.release_approved===true);
 const operations=new Operations({ledger,processEvent:(e,n)=>commerce.processEvent(e,n),sendReceipt,clock,enabled:open&&config.mode==="live"});
 if(open&&config.mode==="live")must(legalBundle&&typeof sendReceipt==="function","Commercial confirmation service required");
 const api=handler({identity,analyses,commerce,origin,enabled:open,durableWebhook:config.mode==="live",legalBundle,diagnosticSecret:config.mode==="live"&&!open?webhookSecret:null,publicOrigin:origin==="https://preventivo.myticssolution.com"?"https://myticssolution.com":null,clock});
 const assets=new Map(await Promise.all(["index.html","checkout.html","ui.js","checkout.js","style.css"].map(async n=>[n,await readFile(new URL((config.mode==="live"?"./live-ui/":"./sandbox-ui/")+n,import.meta.url))])));
 const web=async(req,res)=>{
  const path=String(req.url||"").split("?")[0];
  if(path.startsWith("/api/"))return api(req,res);
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Robots-Tag","noindex, nofollow");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");
  if(!open){res.setHeader("Content-Type","text/html; charset=utf-8");res.setHeader("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'");res.statusCode=503;return res.end("<!doctype html><html lang=it><meta charset=utf-8><title>PREVENTIVO OK</title><h1>PREVENTIVO OK</h1><p>Servizio in preparazione. Acquisti non disponibili.</p></html>")}
  const checkout=path==="/checkout"||path==="/checkout.js";
  res.setHeader("Content-Security-Policy",checkout?"default-src 'none'; script-src 'self' https://cdn.paddle.com; style-src 'self' 'unsafe-inline'; frame-src https://*.paddle.com; connect-src 'self' https://*.paddle.com; img-src 'self' data: https://*.paddle.com; frame-ancestors 'none'; base-uri 'none'":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if(req.method!=="GET"){res.statusCode=405;return res.end()}
  if(path===(config.mode==="live"?"/live-config.js":"/sandbox-config.js")){res.setHeader("Content-Type","text/javascript; charset=utf-8");return res.end((config.mode==="live"?"globalThis.PO_LIVE_TOKEN=":"globalThis.PO_TEST_TOKEN=")+JSON.stringify(clientToken)+";")}
  const names={"/":"index.html","/checkout":"checkout.html","/ui.js":"ui.js","/checkout.js":"checkout.js","/style.css":"style.css"},name=names[path];
  if(!name){res.statusCode=404;return res.end("Non disponibile")}
  res.setHeader("Content-Type",name.endsWith(".html")?"text/html; charset=utf-8":name.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8");res.end(assets.get(name));
 };
 const server=createServer({requestTimeout:30000,headersTimeout:10000,maxHeaderSize:8192},(req,res)=>{web(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()})});
 server.maxConnections=30;server.keepAliveTimeout=5000;
 const cleanup=()=>{const now=clock();identity.sweep(now);analyses.sweep(now);ledger.purgeExpired(now)};
 return {server,ledger,cleanup,operations,close:()=>ledger.close()};
}
export async function start(e=process.env){
 const s=settings(e);must(outside(s.privateDir),"Private directory must be outside repository");
 await mkdir(s.privateDir,{recursive:true,mode:0o700});const dir=await realpath(s.privateDir);must(outside(dir),"Private directory must be outside repository");
 // LIVE credentials are checked by GET only before any listener starts.
 const legalBundle=s.config.checkout_enabled?loadLegalBundle(await readFile(resolve(dir,"legal-approved.json")),release.legal_bundle_sha256):null;
 const send=brevoLive(s.brevo),provider=liveAdapter(s.config,{apiKey:s.apiKey,checkoutOrigin:s.origin});
 await provider.preflight();await checkBrevo(s.brevo);
 const {chromium}=await import("playwright");
 const browserEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("PO_")));
 // Reuse the installed, automatically updated Microsoft Edge on Windows; no browser download.
 const browser=await chromium.launch({...(process.platform==="win32"?{channel:"msedge",chromiumSandbox:true}:{}),env:browserEnv,headless:true,timeout:30000});
 let runtime;try{
 runtime=await compose({...s,legalBundle,sendReceipt:brevoReceipt(s.brevo),dbPath:resolve(dir,"live-orders.db"),send,provider,loadCatalog:(id,now)=>trustedCatalog(resolve(dir,"catalogs"),id,now,true),render:m=>renderPdf(browser,m)});
 runtime.cleanup();const timer=setInterval(()=>{try{runtime.cleanup()}catch{console.error("Commercial cleanup failed")}},60000);timer.unref();
 const worker=setInterval(()=>runtime.operations.tick().catch(()=>console.warn("Commercial operations unavailable")),5000);worker.unref();
 runtime.server.once("close",()=>{clearInterval(timer);clearInterval(worker);runtime.close();browser.close().catch(()=>{})});
 await new Promise((ok,no)=>{runtime.server.once("error",no);runtime.server.listen(s.port,"127.0.0.1",ok)});
 console.log("PREVENTIVO OK LIVE configuration; sales "+(s.config.checkout_enabled?"OPEN":"LOCKED")+"; loopback port "+s.port+"; HTTPS reverse proxy required.");
 return runtime;
 }catch(e){if(runtime){runtime.server.close();}else await browser.close();throw e}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))start().catch(()=>{console.error("LIVE startup blocked. Check private configuration; no secret values logged.");process.exitCode=1});
