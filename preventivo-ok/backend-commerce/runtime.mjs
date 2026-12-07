import {readFile,realpath,mkdir} from "node:fs/promises";
import {resolve,relative,isAbsolute,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createServer} from "node:http";
import {Ledger} from "./ledger.mjs";
import {Identity,brevoSandbox} from "./identity.mjs";
import {Analyses,trustedCatalog} from "./analyses.mjs";
import {Commerce} from "./service.mjs";
import {sandboxAdapter,configCheck} from "./paddle.mjs";
import {handler} from "./http.mjs";
import {renderPdf} from "../demo/reporting/render-pdf.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const root=resolve(fileURLToPath(new URL("../../",import.meta.url)));
const outside=(dir)=>{const rel=relative(root,dir);return rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))||isAbsolute(rel)};
const key=v=>{must(typeof v==="string"&&/^[a-f0-9]{64}$/i.test(v),"Missing 32-byte key");return Buffer.from(v,"hex")};
export function settings(e){
 must(e.PO_MODE==="sandbox"&&e.PO_CONFIRM==="SANDBOX_ONLY"&&!e.PO_LIVE,"Disabled: explicit sandbox confirmation required");
 const u=new URL(e.PO_ORIGIN);must(u.protocol==="https:"&&u.origin===e.PO_ORIGIN,"HTTPS origin required");
 must(/^test_[A-Za-z0-9_]+$/.test(e.PO_PADDLE_CLIENT_TOKEN||""),"Sandbox client-side token required");
 const config={mode:"sandbox",checkout_enabled:true,delivery_enabled:true,release_approved:false,currency:"EUR",gross_cents:1500,billing:"one_time",price_id:e.PO_PADDLE_PRICE_ID,product_id:e.PO_PADDLE_PRODUCT_ID};configCheck(config);
 const port=Number(e.PO_PORT||8788);must(Number.isInteger(port)&&port>=1024&&port<=65535,"Invalid loopback port");
 must(typeof e.PO_PADDLE_API_KEY==="string"&&e.PO_PADDLE_API_KEY.length>16&&typeof e.PO_PADDLE_WEBHOOK_SECRET==="string"&&e.PO_PADDLE_WEBHOOK_SECRET.length>=16,"Missing sandbox credentials");
 const identityKey=key(e.PO_IDENTITY_KEY),ledgerKey=key(e.PO_LEDGER_KEY);must(!identityKey.equals(ledgerKey),"Independent keys required");
 must(e.PO_PRIVATE_DIR&&isAbsolute(e.PO_PRIVATE_DIR),"Private absolute directory required");
 const recipients=String(e.PO_BREVO_TEST_RECIPIENTS||"").split(",").map(s=>s.trim()).filter(Boolean);must(recipients.length>0&&recipients.length<=10,"Explicit test recipients required");
 return {config,port,origin:u.origin,privateDir:resolve(e.PO_PRIVATE_DIR),identityKey,ledgerKey,clientToken:e.PO_PADDLE_CLIENT_TOKEN,apiKey:e.PO_PADDLE_API_KEY,webhookSecret:e.PO_PADDLE_WEBHOOK_SECRET,brevo:{apiKey:e.PO_BREVO_API_KEY,sender:e.PO_BREVO_SENDER,allowedRecipients:recipients}};
}
export async function compose({config,origin,clientToken,dbPath,ledgerKey,identityKey,send,provider,loadCatalog,render,webhookSecret,clock=Date.now}){
 const ledger=new Ledger(dbPath,ledgerKey);
 const identity=new Identity({key:identityKey,send}),analyses=new Analyses({loadCatalog});
 const commerce=new Commerce({config,ledger,provider,render,getAnalysis:(id,a,now)=>analyses.get(id,a,now),webhookSecret});
 const api=handler({identity,analyses,commerce,origin,enabled:true,clock});
 const assets=new Map(await Promise.all(["index.html","checkout.html","ui.js","checkout.js","style.css"].map(async n=>[n,await readFile(new URL("./sandbox-ui/"+n,import.meta.url))])));
 const web=async(req,res)=>{
  const path=String(req.url||"").split("?")[0];
  if(path.startsWith("/api/"))return api(req,res);
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Robots-Tag","noindex, nofollow");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Content-Type-Options","nosniff");
  const checkout=path==="/checkout"||path==="/checkout.js";
  res.setHeader("Content-Security-Policy",checkout?"default-src 'none'; script-src 'self' https://cdn.paddle.com; style-src 'self' 'unsafe-inline'; frame-src https://*.paddle.com; connect-src 'self' https://*.paddle.com; img-src 'self' data: https://*.paddle.com; frame-ancestors 'none'; base-uri 'none'":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if(req.method!=="GET"){res.statusCode=405;return res.end()}
  if(path==="/sandbox-config.js"){res.setHeader("Content-Type","text/javascript; charset=utf-8");return res.end("globalThis.PO_TEST_TOKEN="+JSON.stringify(clientToken)+";")}
  const names={"/":"index.html","/checkout":"checkout.html","/ui.js":"ui.js","/checkout.js":"checkout.js","/style.css":"style.css"},name=names[path];
  if(!name){res.statusCode=404;return res.end("Non disponibile")}
  res.setHeader("Content-Type",name.endsWith(".html")?"text/html; charset=utf-8":name.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8");res.end(assets.get(name));
 };
 const server=createServer({requestTimeout:30000,headersTimeout:10000,maxHeaderSize:8192},(req,res)=>{web(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()})});
 server.maxConnections=30;server.keepAliveTimeout=5000;
 const cleanup=()=>{const now=clock();identity.sweep(now);analyses.sweep(now);ledger.purgeExpired(now)};
 return {server,ledger,cleanup,close:()=>ledger.close()};
}
export async function start(e=process.env){
 const s=settings(e);must(outside(s.privateDir),"Private directory must be outside repository");
 await mkdir(s.privateDir,{recursive:true,mode:0o700});const dir=await realpath(s.privateDir);must(outside(dir),"Private directory must be outside repository");
 // Explicit isolated checkout workspace: no production API base, no static repository serving.
 const send=brevoSandbox(s.brevo),provider=sandboxAdapter(s.config,{apiKey:s.apiKey,checkoutOrigin:s.origin});
 const {chromium}=await import("playwright");const browser=await chromium.launch();
 let runtime;try{
 runtime=await compose({...s,dbPath:resolve(dir,"sandbox-orders.db"),send,provider,loadCatalog:(id,now)=>trustedCatalog(resolve(dir,"catalogs"),id,now),render:m=>renderPdf(browser,m)});
 runtime.cleanup();const timer=setInterval(()=>{try{runtime.cleanup()}catch{console.error("Sandbox cleanup failed")}},60000);timer.unref();
 runtime.server.once("close",()=>{clearInterval(timer);runtime.close();browser.close().catch(()=>{})});
 await new Promise((ok,no)=>{runtime.server.once("error",no);runtime.server.listen(s.port,"127.0.0.1",ok)});
 console.log("PREVENTIVO OK SANDBOX only; loopback port "+s.port+"; HTTPS reverse proxy required.");
 return runtime;
 }catch(e){if(runtime){runtime.server.close();}else await browser.close();throw e}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))start().catch(()=>{console.error("Sandbox startup blocked. Check private configuration; no secret values logged.");process.exitCode=1});
