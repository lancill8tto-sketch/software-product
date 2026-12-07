// OFFLINE CONTRACT MODEL. Not an HTTP handler, payment SDK, or production ledger.
// Trusted arguments must be derived by the future server, never from browser assertions.
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {sourcePolicy} from "../source-policy.mjs";
import {localDate} from "../core.mjs";
const sha=s=>createHash("sha256").update(s).digest("hex");
const id=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const hash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const money=n=>Number.isSafeInteger(n)&&n>0;
const time=n=>Number.isSafeInteger(n)&&n>=0;
const must=(v,m)=>{if(!v)throw Error(m)};
// The server must load the reviewed catalog and report from its own trusted records.
// Browser sends only an explicit acknowledgement of the exact offer shown.
const policy=(a,now)=>sourcePolicy(a?.catalog,a?.territory,localDate(new Date(now)));
const binding=(a,p)=>sha(JSON.stringify([a.ownerId,a.reportHash,p.identity,p.noticeVersion,p.noticeText,p.ackText]));
export function offerSource(a,now){
 must(time(now)&&id(a?.ownerId)&&hash(a?.reportHash),"Invalid analysis binding");
 const p=policy(a,now);must(p.allowed,"Catalog unavailable");
 return {tier:p.tier,identity:p.identity,noticeVersion:p.noticeVersion,noticeText:p.noticeText,ackText:p.ackText,offerId:binding(a,p)};
}
export function recordSourceAcceptance(a,submission,now){
 const offer=offerSource(a,now);must(offer.tier==="alternative"&&submission?.accepted===true&&submission.offerId===offer.offerId,"Missing or stale acknowledgement");
 return {...offer,ownerId:a.ownerId,reportHash:a.reportHash,acceptedAt:now};
}
function receiptValid(a,p,now){
 const r=a.sourceReceipt;if(!r||!time(r.acceptedAt)||r.acceptedAt>now||now-r.acceptedAt>30*60*1000)return false;
 return r.ownerId===a.ownerId&&r.reportHash===a.reportHash&&r.offerId===binding(a,p)&&r.noticeVersion===p.noticeVersion&&r.noticeText===p.noticeText&&r.ackText===p.ackText&&JSON.stringify(r.identity)===JSON.stringify(p.identity)&&r.tier==="alternative";
}
export function ready(a,now=Date.now()){
 if(!time(now)||!a||a.confirmed!==true||a.eligible!==true||!Number.isInteger(a.totalLines)||a.totalLines<1||a.totalLines>200||a.matchedLines!==a.totalLines||!hash(a.reportHash)||!id(a.ownerId)||!hash(a.verifiedContactHash))return false;
 const p=policy(a,now);return p.allowed&&(!p.requiresNotice||receiptValid(a,p,now));
}
export function newLabOrder(config,a,orderId,now){
 must(config?.mode==="laboratory"&&config.payments_enabled===false&&config.delivery_enabled===false,"Real transactions disabled");
 must(ready(a,now),"Analysis incomplete, source acknowledgement missing, or recipient not verified");
 const p=policy(a,now);
 must(id(orderId)&&time(now)&&id(config.price_id)&&money(config.amount_cents)&&config.currency==="EUR"&&config.billing==="one_time","No configured test price");
 return {id:orderId,ownerId:a.ownerId,contactHash:a.verifiedContactHash,reportHash:a.reportHash,source:{tier:p.tier,identity:p.identity,receipt:p.requiresNotice?structuredClone(a.sourceReceipt):null},currency:config.currency,amount:config.amount_cents,priceId:config.price_id,createdAt:now,expiresAt:now+30*60*1000,state:"awaiting_transaction",transactionId:null,eventIds:[],delivery:null,mode:"laboratory"};
}
export function bindTransaction(o,tx){
 must(o.state==="awaiting_transaction"&&id(tx),"Invalid transaction binding");
 return {...o,transactionId:tx,state:"awaiting_payment"};
}
// Adapter contract: payment event has ALREADY been authenticated and reconciled with provider API by trusted server.
// This laboratory contains no Paddle signature adapter, webhook route or real credentials.
export function applyReconciledEvent(o,e,now){
 must(o.mode==="laboratory"&&e?.mode==="laboratory"&&e.reconciled===true&&time(now)&&id(e.id),"Unreconciled or non-lab event");
 must(e.orderId===o.id&&e.transactionId===o.transactionId&&o.transactionId,"Wrong transaction/order");
 if(o.eventIds.includes(e.id))return o;
 const eventIds=[...o.eventIds,e.id];
 if(e.kind==="refund"||e.kind==="chargeback"){
  return {...o,eventIds,state:"revoked",delivery:null};
 }
 if(e.kind!=="completed")return {...o,eventIds};
 must(e.currency===o.currency&&e.amount===o.amount&&e.priceId===o.priceId&&e.quantity===1,"Price, currency, or quantity mismatch");
 if(o.state==="revoked")return {...o,eventIds};
 if(o.state==="paid"||o.state==="delivered")return {...o,eventIds};
 must(o.state==="awaiting_payment","Invalid order state");
 // Late settlements are flagged for reconciliation/refund; never issue a report automatically.
 return {...o,eventIds,state:now>o.expiresAt?"late_payment_review":"paid"};
}
export function issueLabDelivery(o,ownerId,contactHash,reportHash,now){
 must(o.state==="paid"&&o.ownerId===ownerId&&o.contactHash===contactHash&&o.reportHash===reportHash&&time(now),"Delivery forbidden");
 must(!o.delivery,"Delivery already prepared");
 const token=randomBytes(32).toString("base64url");
 return {order:{...o,delivery:{tokenHash:sha(token),expiresAt:now+15*60*1000,used:false}},token};
}
export function redeemLabDelivery(o,ownerId,token,now){
 must(o.state==="paid"&&o.ownerId===ownerId&&o.delivery&&!o.delivery.used&&time(now)&&now<=o.delivery.expiresAt,"Delivery unavailable");
 must(typeof token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(token),"Invalid token");
 must(timingSafeEqual(Buffer.from(sha(token),"hex"),Buffer.from(o.delivery.tokenHash,"hex")),"Invalid token");
 return {...o,state:"delivered",delivery:{...o.delivery,used:true}};
}
// Production implementation must enforce unique provider transaction and event IDs across all orders,
// durable atomic transitions, verified recipient, report integrity, and authenticated download.
