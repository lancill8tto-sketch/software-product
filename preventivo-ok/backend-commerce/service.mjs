import {randomUUID} from "node:crypto";
import {configCheck,verifySignature,reconcileCompleted,revokedAdjustment,validTransaction} from "./paddle.mjs";
import {sha} from "./ledger.mjs";
import {legalOffer,acceptLegal} from "./legal.mjs";
import {receiptPayload,enqueue,supportCase,supportSummary} from "./operations.mjs";
import {createInternalReport} from "../demo/reporting/model.mjs";
import {monitorAllows} from "../demo/catalog-loader.mjs";
import {sourcePolicy} from "../demo/source-policy.mjs";
import {localDate} from "../demo/core.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const digest=x=>sha(JSON.stringify(x));
export function sourceOffer(a,auth,now=Date.now()){
 must(auth?.verified===true&&auth.ownerId===a.ownerId&&auth.contactHash===a.contactHash,"Verified owner required");
 must(monitorAllows(a.record,a.catalog,new Date(now)),"Catalog unavailable");
 const p=sourcePolicy(a.catalog,a.record.name,localDate(new Date(now)));
 // Bind to exact analysis, verified account, lines, source and warning, not a browser flag.
 const offerId=digest([a.id,auth.ownerId,auth.contactHash,a.lines,a.declaredTotal,a.supplierVat,p.identity,p.noticeVersion,p.noticeText,p.ackText]);
 return {offerId,attribution:p.identity?.attribution||"",tier:p.tier,noticeVersion:p.noticeVersion,noticeText:p.noticeText,ackText:p.ackText};
}
export function acceptSource(a,auth,submitted,now=Date.now()){
 const o=sourceOffer(a,auth,now);must(o.tier==="alternative"&&submitted?.accepted===true&&submitted.offerId===o.offerId,"Missing or stale acknowledgement");
 return {...o,acceptedAt:now};
}
export function receiptOk(a,auth,now){
 const o=sourceOffer(a,auth,now),r=a.sourceReceipt;
 return o.tier==="official"||!!(r&&r.offerId===o.offerId&&r.noticeVersion===o.noticeVersion&&r.noticeText===o.noticeText&&r.ackText===o.ackText&&Number.isSafeInteger(r.acceptedAt)&&r.acceptedAt<=now&&now-r.acceptedAt<=1800000);
}
// Dependency boundary: getAnalysis and auth are trusted private server functions, never request JSON.
// No HTTP endpoint or public checkout is installed by this module.
// Ignore only positively identified unrelated transactions. Ambiguous or orphaned PREVENTIVO OK orders fail closed.
export function unrelatedTransaction(tx,config){
 const items=tx?.items;
 return validTransaction(tx?.id)&&!tx.custom_data?.po_order&&Array.isArray(items)&&items.length>0&&items.every(i=>typeof i?.price?.id==="string"&&typeof i?.price?.product_id==="string"&&i.price.id!==config.price_id&&i.price.product_id!==config.product_id);
}
export class Commerce{
 constructor({config,ledger,provider,render,getAnalysis,webhookSecret,legalBundle=null}){configCheck(config);Object.assign(this,{config,ledger,provider,render,getAnalysis,webhookSecret,legalBundle})}
 async checkout(analysisId,auth,now=Date.now(),legalAcceptance=null){
  must(this.config.checkout_enabled===true&&(this.config.mode!=="live"||this.config.release_approved===true),"Sales locked");
  must(auth?.verified===true&&typeof auth.ownerId==="string"&&auth.ownerId&&/^[a-f0-9]{64}$/.test(auth.contactHash),"Verified owner required");
  const a=await this.getAnalysis(analysisId,auth,now);must(a?.id===analysisId&&a.ownerId===auth.ownerId&&a.contactHash===auth.contactHash&&a.confirmed===true,"Analysis not confirmed");
  must(receiptOk(a,auth,now),"Source acknowledgement required");
  const legalReceipt=this.config.mode==="live"?acceptLegal(this.legalBundle,a,auth,sourceOffer(a,auth,now),legalAcceptance,now):null;
  const model=createInternalReport({lines:a.lines,declaredTotal:a.declaredTotal,catalog:a.catalog,record:a.record,acknowledged:true,supplierVat:a.supplierVat,now:new Date(now)});
  const pdf=Buffer.from(await this.render(model));
  const o={id:randomUUID(),analysisId,ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),priceId:this.config.price_id,productId:this.config.product_id,amount:1500,currency:"EUR",expiresAt:now+30*60000,deliveryUntil:now+24*3600000,sourceReceipt:a.sourceReceipt||null,sourceAttribution:sourceOffer(a,auth,now).attribution,legalReceipt};
  // Durable unique analysis reservation before contacting provider. Ambiguous API failure is held for manual reconciliation; no automatic duplicate charge.
  this.ledger.reserve(o,pdf,this.config.mode==="live"?receiptPayload(o,this.legalBundle,auth.email):null);
  try{const tx=await this.provider.create(o);this.ledger.bind(o.id,tx.id);return {orderId:o.id,checkoutUrl:tx.url,amount:1500,currency:"EUR"}}
  catch(e){this.ledger.hold(o.id);throw Error("Checkout requires manual reconciliation",{cause:e})}
 }
 async webhook(raw,header,now=Date.now()){
  const e=verifySignature(raw,header,this.webhookSecret,now);
  return this.processEvent(e,now);
 }
 queueWebhook(raw,header,now){must(this.config.mode==="live"&&this.config.checkout_enabled&&this.config.release_approved,"Sales locked");return enqueue(this.ledger,verifySignature(raw,header,this.webhookSecret,now),now)}
 requestSupport(id,auth,kind,now){must(this.config.checkout_enabled,"Sales locked");return supportCase(this.ledger,id,auth,kind,now,{notify:this.config.mode==='live'})}
 supportStatus(id,auth){return supportSummary(this.ledger,id,auth)}
 async processEvent(e,now){
  if(e.event_type==="transaction.completed"){
   const txId=e.data?.id;must(validTransaction(txId),"Invalid transaction");const o=this.ledger.byTx(txId);if(!o){const other=await this.provider.transaction(txId);must(other?.id===txId&&unrelatedTransaction(other,this.config),"Unknown or orphaned PREVENTIVO OK transaction");return null}
   const tx=await this.provider.transaction(txId);reconcileCompleted(tx,o);
   const adjustments=await this.provider.adjustments(txId);
   if(adjustments.some(a=>revokedAdjustment(a,txId)))return this.ledger.event(o.id,e.event_id,"revoke",now);
   return this.ledger.event(o.id,e.event_id,"complete",now);
  }
  if(["adjustment.created","adjustment.updated"].includes(e.event_type)){
   const a=await this.provider.adjustment(e.data?.id);must(a.id===e.data.id&&a.transaction_id===e.data.transaction_id,"Adjustment mismatch");
   must(validTransaction(a.transaction_id),"Invalid transaction");const o=this.ledger.byTx(a.transaction_id);if(!o){const other=await this.provider.transaction(a.transaction_id);must(other?.id===a.transaction_id&&unrelatedTransaction(other,this.config),"Unknown or orphaned PREVENTIVO OK transaction");return null}
   return this.ledger.event(o.id,e.event_id,revokedAdjustment(a,o.transactionId)?"revoke":"ignore",now);
  }
  return null;
 }
 async ensurePaid(id,auth,now){
  must(this.config.delivery_enabled===true&&(this.config.mode!=="live"||this.config.release_approved===true),"Delivery locked");
  const o=this.ledger.read(id);must(auth?.verified===true&&["paid","delivered"].includes(o?.state)&&o.ownerId===auth.ownerId&&o.contactHash===auth.contactHash&&now<=o.deliveryUntil,"Delivery forbidden");
  reconcileCompleted(await this.provider.transaction(o.transactionId),o);
  must(!(await this.provider.adjustments(o.transactionId)).some(a=>revokedAdjustment(a,o.transactionId)),"Payment under dispute or refund");
 }
 async issue(id,auth,now=Date.now(),recover=false){await this.ensurePaid(id,auth,now);return this.ledger.issue(id,auth,now,recover)}
 async redeem(id,auth,t,now=Date.now()){await this.ensurePaid(id,auth,now);return this.ledger.redeem(id,auth,t,now)}
}
