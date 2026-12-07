// OFFLINE CONTRACT MODEL. Not an HTTP handler, payment SDK, or production ledger.
// Trusted arguments must be derived by the future server, never from browser assertions.
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
const sha=s=>createHash("sha256").update(s).digest("hex");
const id=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const hash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const money=n=>Number.isSafeInteger(n)&&n>0;
const time=n=>Number.isSafeInteger(n)&&n>=0;
const must=(v,m)=>{if(!v)throw Error(m)};
export function ready(a){
 return Boolean(a&&a.confirmed===true&&a.catalogVerified===true&&a.eligible===true&&Number.isInteger(a.totalLines)&&a.totalLines>0&&a.totalLines<=200&&a.matchedLines===a.totalLines&&hash(a.reportHash)&&id(a.ownerId)&&hash(a.verifiedContactHash));
}
export function newLabOrder(config,a,orderId,now){
 must(config?.mode==="laboratory"&&config.payments_enabled===false&&config.delivery_enabled===false,"Real transactions disabled");
 must(ready(a),"Analysis incomplete or recipient not verified");
 must(id(orderId)&&time(now)&&id(config.price_id)&&money(config.amount_cents)&&config.currency==="EUR"&&config.billing==="one_time","No configured test price");
 return {id:orderId,ownerId:a.ownerId,contactHash:a.verifiedContactHash,reportHash:a.reportHash,currency:config.currency,amount:config.amount_cents,priceId:config.price_id,createdAt:now,expiresAt:now+30*60*1000,state:"awaiting_transaction",transactionId:null,eventIds:[],delivery:null,mode:"laboratory"};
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
