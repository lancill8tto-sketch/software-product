// Explicit local-only, read-only provider evidence. No financial or email writes.
import {DatabaseSync} from "node:sqlite";
import {lstatSync,realpathSync} from "node:fs";
import {isAbsolute,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {liveAdapter,validTransaction,reconcileCompleted,revokedAdjustment} from "./paddle.mjs";
import {unseal} from "./operations.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const identifier=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export async function inspectPayment(db,provider,config,orderId,transactionId){
 must(identifier(orderId)&&validTransaction(transactionId),"Invalid references");
 const row=db.prepare("SELECT id,tx,state,data FROM orders WHERE id=?").get(orderId);
 must(row&&(!row.tx||row.tx===transactionId),"Order mismatch");
 const order=JSON.parse(row.data);
 must(order.id===orderId&&order.priceId===config.price_id&&order.productId===config.product_id&&order.amount===1500&&order.currency==="EUR","Order configuration mismatch");
 const other=db.prepare("SELECT id FROM orders WHERE tx=? AND id<>?").get(transactionId,orderId);
 must(!other,"Transaction already bound to another order");
 const tx=await provider.transaction(transactionId);
 must(tx?.id===transactionId&&tx.custom_data?.po_order===orderId,"Provider binding mismatch");
 // Never infer success from checkout creation or a non-completed transaction.
 const result={orderId,transactionId,localState:row.state,bound:row.tx===transactionId,financialAction:false};
 if(tx.status!=="completed")return {...result,evidence:"not_verified_completed"};
 reconcileCompleted(tx,{...order,transactionId});
 const adjustments=await provider.adjustments(transactionId);
 must(Array.isArray(adjustments)&&adjustments.every(a=>a?.transaction_id===transactionId),"Adjustment evidence incomplete or mismatched");
 // Any adjustment requires an operator decision, even if not an automatic revocation.
 return {...result,evidence:adjustments.some(a=>revokedAdjustment(a,transactionId))?"refund_or_dispute":adjustments.length?"adjustment_review":"completed_verified",adjustmentCount:adjustments.length};
}
export function brevoEventReader({apiKey,fetchImpl=fetch}){
 must(typeof apiKey==="string"&&apiKey.length>16,"Missing Brevo credential");
 return async messageId=>{
  const q=new URLSearchParams({messageId,days:"90",limit:"1000"});
  const res=await fetchImpl("https://api.brevo.com/v3/smtp/statistics/events?"+q,{method:"GET",headers:{"api-key":apiKey,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
  must(res.ok,"Brevo evidence unavailable");
  const j=await res.json();must(Array.isArray(j.events)&&j.events.length<1000&&j.events.every(e=>e.messageId===messageId),"Incomplete or mismatched email evidence");
  return j.events;
 };
}
export async function inspectDelivery(db,key,reader,scope,id){
 must(["receipt","support"].includes(scope)&&identifier(id),"Invalid reference");
 const r=db.prepare("SELECT message_ref,accepted FROM po_message_refs WHERE scope=? AND object_id=?").get(scope,id);
 if(!r)return {scope,id,evidence:"no_provider_reference"};
 const messageId=unseal(key,"message:"+scope+":"+id,r.message_ref);
 const events=await reader(messageId);
 must(Array.isArray(events)&&events.length<1000&&events.every(e=>e?.messageId===messageId&&typeof e.event==="string"&&Number.isFinite(Date.parse(e.date))),"Invalid provider events");
 const types=new Set(events.map(e=>e.event.toLowerCase()));
 const failed=[...types].some(e=>["hardbounces","softbounces","hardbounce","softbounce","blocked","error","invalid","spam","complaint"].includes(e));
 return {scope,id,acceptedAt:new Date(r.accepted).toISOString(),evidence:failed?"delivery_issue_review":types.has("delivered")?"provider_reported_delivered":"delivery_unconfirmed",eventCount:events.length};
}
async function cli(){
 const [cmd,...args]=process.argv.slice(2);
 must((cmd==="payment"&&args.length===2)||(cmd==="email"&&args.length===2),"Use payment ORDER TX or email receipt|support ID");
 const dir=process.env.PO_PRIVATE_DIR;must(dir&&isAbsolute(dir),"Private server directory required");
 const file=join(realpathSync(dir),"live-orders.db");must(lstatSync(file).isFile()&&realpathSync(file)===file,"Existing private ledger required");
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;");
  let result;
  if(cmd==="payment"){
   const config={mode:"live",checkout_enabled:false,delivery_enabled:false,release_approved:false,currency:"EUR",gross_cents:1500,billing:"one_time",price_id:process.env.PO_PADDLE_PRICE_ID,product_id:process.env.PO_PADDLE_PRODUCT_ID};
   const provider=liveAdapter(config,{apiKey:process.env.PO_PADDLE_API_KEY,checkoutOrigin:process.env.PO_ORIGIN});
   result=await inspectPayment(db,provider,config,...args);
  }else{
   const hex=process.env.PO_LEDGER_KEY;must(/^[a-fA-F0-9]{64}$/.test(hex||""),"Ledger key required");
   result=await inspectDelivery(db,Buffer.from(hex,"hex"),brevoEventReader({apiKey:process.env.PO_BREVO_API_KEY}),...args);
  }
  console.log(JSON.stringify(result,null,2));
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)cli().catch(()=>{console.error("PREVENTIVO OK — verifica non completata; nessuna operazione finanziaria o invio eseguito.");process.exitCode=1});
