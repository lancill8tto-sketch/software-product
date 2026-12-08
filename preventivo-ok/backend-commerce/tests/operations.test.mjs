import {inspectPayment,inspectDelivery,brevoEventReader} from "../provider-review.mjs";
import {adminReport,adminHistory,adminTransition} from "../admin-support.mjs";
import test from "node:test";import assert from "node:assert/strict";import {randomBytes} from "node:crypto";import {Ledger,sha} from "../ledger.mjs";import {Operations,enqueue,receiptPayload,supportCase,supportSummary,unseal} from "../operations.mjs";import {Identity,brevoReceipt} from "../identity.mjs";
const now=Date.parse("2026-12-08T00:00:00Z"),tx="txn_"+"t".repeat(26),evt="evt_"+"e".repeat(26),email="fixture@example.invalid",auth={verified:true,ownerId:"owner",contactHash:"contact",email},bundle={bundleHash:"hash",version:"v1",terms:"Synthetic terms",privacy:"Synthetic privacy"},pdf=Buffer.from("%PDF-1.7 fixture");
function setup(){const l=new Ledger(":memory:",randomBytes(32)),o={id:"order",analysisId:"analysis",ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),expiresAt:now+1800000,deliveryUntil:now+86400000,legalReceipt:{bundleHash:"hash",acceptedAt:now}};l.reserve(o,pdf,receiptPayload(o,bundle,email));l.bind(o.id,tx);return l}
test("confirmation is encrypted, sent only after payment, then erased",async()=>{const l=setup(),sent=[],worker=new Operations({ledger:l,enabled:true,clock:()=>now,processEvent:async()=>{},sendReceipt:async x=>{sent.push(x);return "fixture-message-"+sent.length}});try{const r=l.db.prepare("SELECT payload FROM po_receipts").get();assert.doesNotMatch(Buffer.from(r.payload).toString(),/fixture@example/);assert.equal(unseal(l.key,"receipt:order",r.payload).email,email);await worker.tick();assert.equal(sent.length,0);l.event("order",evt,"complete",now);await worker.tick();await worker.tick();assert.equal(sent.length,1);assert.match(sent[0].text,/Synthetic terms/);assert.equal(l.db.prepare("SELECT state,payload FROM po_receipts").get().state,"sent");assert.equal(l.db.prepare("SELECT payload FROM po_receipts").get().payload,null)}finally{l.close()}});
test("queue deduplicates, retries and isolates ambiguous outcomes",async()=>{const l=setup();let n=now,calls=0;const e={event_id:evt,event_type:"transaction.completed",data:{id:tx}},worker=new Operations({ledger:l,enabled:true,clock:()=>n,processEvent:async()=>{calls++;throw Error("fixture unavailable")},sendReceipt:async()=>{throw Error("must not send")}});try{assert.equal(enqueue(l,e,n),true);assert.equal(enqueue(l,e,n),false);assert.throws(()=>enqueue(l,{...e,data:{id:"txn_"+"x".repeat(26)}},n));assert.throws(()=>enqueue(l,{...e,event_id:"ntfsimevt_"+"e".repeat(26)},n));for(let i=0;i<5;i++){await worker.tick();n+=3600001}assert.equal(calls,5);assert.equal(l.db.prepare("SELECT state FROM po_inbox").get().state,"review");assert.equal(l.read("order").state,"awaiting_payment")}finally{l.close()}});
test("support cases restricted to verified owner and deduplicated",()=>{const l=setup();try{assert.throws(()=>supportCase(l,"order",{...auth,ownerId:"other"},"refund",now));assert.throws(()=>supportCase(l,"order",auth,"arbitrary",now));const c=supportCase(l,"order",auth,"refund",now);assert.equal(c.state,"open");assert.equal(supportCase(l,"order",auth,"refund",now).id,c.id);assert.equal(supportSummary(l,"order",auth).length,1);assert.equal(l.read("order").state,"awaiting_payment")}finally{l.close()}});
test("identity retains only encrypted recipient; receipt adapter closed cannot send",async()=>{let code;const i=new Identity({key:randomBytes(32),send:async(e,c)=>{code=c}});const ch=await i.request(email,"fixture",now);assert.doesNotMatch(JSON.stringify([...i.challenges]),/fixture@example/);const s=i.verify(ch,code,"fixture",now);assert.doesNotMatch(JSON.stringify([...i.sessions]),/fixture@example/);assert.equal(i.auth(s,now).email,email);let calls=0;const send=brevoReceipt({apiKey:"synthetic-key-not-real",sender:email,enabled:false,fetchImpl:async()=>{calls++}});await assert.rejects(()=>send({email,text:"fixture"}));assert.equal(calls,0)});
test("uncertain confirmation retained for manual review without duplicate dispatch",async()=>{const l=setup();let calls=0;try{l.event("order",evt,"complete",now);const w=new Operations({ledger:l,enabled:true,clock:()=>now,processEvent:async()=>{},sendReceipt:async()=>{calls++;throw Error("timeout")}});await w.tick();await w.tick();assert.equal(calls,1);assert.equal(l.db.prepare("SELECT state FROM po_receipts").get().state,"review")}finally{l.close()}});

test("withdrawal acknowledgement encrypted, durable, deduplicated and not a refund",async()=>{const l=setup(),sent=[],worker=new Operations({ledger:l,enabled:true,clock:()=>now,processEvent:async()=>{},sendReceipt:async x=>{sent.push(x);return "fixture-message-"+sent.length}});try{const a=supportCase(l,"order",auth,"withdrawal",now,{notify:true});assert.equal(a.confirmation,"waiting");assert.equal(supportCase(l,"order",auth,"withdrawal",now+1,{notify:true}).id,a.id);assert.doesNotMatch(Buffer.from(l.db.prepare("SELECT payload FROM po_support_ack").get().payload).toString(),/fixture@example/);await worker.tick();await worker.tick();assert.equal(sent.length,1);assert.match(sent[0].text,/Recesso/);assert.match(sent[0].text,new RegExp(a.id));assert.equal(sent[0].subject,"PREVENTIVO OK - ricezione richiesta");assert.equal(supportSummary(l,"order",auth)[0].confirmation,"sent");assert.equal(l.db.prepare("SELECT payload FROM po_support_ack").get().payload,null);assert.equal(l.read("order").state,"awaiting_payment")}finally{l.close()}});
test("uncertain assistance email is never blindly resent",async()=>{const l=setup();let calls=0;try{supportCase(l,"order",auth,"refund",now,{notify:true});const w=new Operations({ledger:l,enabled:true,clock:()=>now,processEvent:async()=>{},sendReceipt:async()=>{calls++;throw Error("timeout")}});await w.tick();await w.tick();assert.equal(calls,1);assert.equal(supportCase(l,"order",auth,"refund",now,{notify:true}).confirmation,"review")}finally{l.close()}});
test("assistance email uses approved subject",async()=>{let body;const send=brevoReceipt({apiKey:"synthetic-key-not-real",sender:email,enabled:true,fetchImpl:async(_url,options)=>{body=JSON.parse(options.body);return {ok:true,json:async()=>({messageId:"fixture"})}}});await send({email,text:"fixture",subject:"PREVENTIVO OK - ricezione richiesta"});assert.equal(body.subject,"PREVENTIVO OK - ricezione richiesta");await assert.rejects(()=>send({email,text:"fixture",subject:"other"}))});

test("private administrative review records transitions, rejects stale updates and cannot change money",()=>{
 const l=setup();try{
  const c=supportCase(l,"order",auth,"refund",now,{notify:true});
  assert.equal(adminReport(l.db).cases.items[0].id,c.id);
  assert.equal(adminHistory(l.db,c.id).items.length,0);
  const a={id:c.id,expected:"open",next:"in_review",reason:"assigned",actor:"fixture-admin",now};
  assert.throws(()=>adminTransition(l.db,{...a,next:"closed",reason:"response_recorded"}));
  assert.equal(adminTransition(l.db,a).financialAction,false);
  assert.throws(()=>adminTransition(l.db,a));
  assert.throws(()=>adminTransition(l.db,{...a,expected:"in_review",next:"closed",reason:"refund_paid"}));
  assert.equal(adminTransition(l.db,{...a,expected:"in_review",next:"closed",reason:"response_recorded",now:now+1}).state,"closed");
  assert.equal(adminReport(l.db).cases.items.length,0);
  assert.equal(adminHistory(l.db,c.id).items.length,2);
  assert.equal(adminHistory(l.db,c.id,1).truncated,true);
  assert.equal(supportSummary(l,"order",auth)[0].state,"closed");
  assert.equal(adminTransition(l.db,{...a,expected:"closed",next:"in_review",reason:"reopened",now:now+2}).state,"in_review");
  assert.equal(adminHistory(l.db,c.id).items.length,3);
  assert.equal(l.read("order").state,"awaiting_payment");
  assert.equal(l.db.prepare("SELECT state FROM po_support_ack").get().state,"waiting");
  assert.doesNotMatch(JSON.stringify(adminReport(l.db)),/fixture@example|contactHash|payload/);
 }finally{l.close()}
});
test("private report separates ambiguous payments, webhook events and email attempts without modifying them",()=>{
 const l=setup();try{
  const c=supportCase(l,"order",auth,"complaint",now,{notify:true});
  l.db.prepare("UPDATE po_support_ack SET state='review' WHERE case_id=?").run(c.id);
  l.db.prepare("UPDATE po_receipts SET state='review' WHERE order_id=?").run("order");
  enqueue(l,{event_id:evt,event_type:"transaction.completed",data:{id:tx}},now);
  l.db.prepare("UPDATE po_inbox SET state='review' WHERE id=?").run(evt);
  l.db.prepare("UPDATE orders SET state='manual_review' WHERE id=?").run("order");
  const report=adminReport(l.db);
  assert.equal(report.confirmations.items[0].case_id,c.id);
  assert.equal(report.receipts.items[0].order_id,"order");
  assert.equal(report.events.items[0].id,evt);
  assert.equal(report.orders.items[0].state,"manual_review");
  assert.throws(()=>adminReport(l.db,0));
  assert.equal(l.read("order").state,"manual_review");
  assert.equal(l.db.prepare("SELECT state FROM po_support_ack").get().state,"review");
 }finally{l.close()}
});

test("provider references are encrypted, persist after dispatch, and delivery is not inferred",async()=>{
 const l=setup(),messageId="<fixture@provider.invalid>";
 try{
  const c=supportCase(l,"order",auth,"refund",now,{notify:true});
  await new Operations({ledger:l,enabled:true,clock:()=>now,processEvent:async()=>{},sendReceipt:async()=>messageId}).tick();
  const r=l.db.prepare("SELECT message_ref FROM po_message_refs WHERE object_id=?").get(c.id);
  assert.doesNotMatch(Buffer.from(r.message_ref).toString(),/fixture@provider/);
  const event={messageId,event:"delivered",date:new Date(now).toISOString(),email:"private@example.invalid"};
  assert.equal((await inspectDelivery(l.db,l.key,async()=>[],"support",c.id)).evidence,"delivery_unconfirmed");
  const delivered=await inspectDelivery(l.db,l.key,async()=>[event],"support",c.id);
  assert.equal(delivered.evidence,"provider_reported_delivered");
  assert.doesNotMatch(JSON.stringify(delivered),/private@example|fixture@provider/);
  await assert.rejects(()=>inspectDelivery(l.db,l.key,async()=>[{...event,messageId:"other"}],"support",c.id));
  assert.equal((await inspectDelivery(l.db,l.key,async()=>[event,{...event,event:"blocked"}],"support",c.id)).evidence,"delivery_issue_review");
  assert.equal((await inspectDelivery(l.db,l.key,async()=>[],"receipt","order")).evidence,"no_provider_reference");
  let request;
  const reader=brevoEventReader({apiKey:"synthetic-key-not-real",fetchImpl:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({events:[event]})}}});
  await reader(messageId);assert.equal(request.options.method,"GET");assert.equal(new URL(request.url).searchParams.get("messageId"),messageId);
 }finally{l.close()}
});
test("manual payment inspection requires exact order and provider binding, never unlocks the ledger",async()=>{
 const l=setup(),pid="pri_"+"p".repeat(26),pro="pro_"+"q".repeat(26),config={price_id:pid,product_id:pro};
 try{
  const order=l.read("order");l.db.prepare("UPDATE orders SET data=? WHERE id=?").run(JSON.stringify({...order,priceId:pid,productId:pro,amount:1500,currency:"EUR"}),"order");
  const transaction={id:tx,status:"completed",collection_mode:"automatic",currency_code:"EUR",custom_data:{po_order:"order"},items:[{quantity:1,price:{id:pid,product_id:pro,billing_cycle:null}}],details:{totals:{currency_code:"EUR",grand_total:"1500",total:"1500",balance:"0",credit:"0",discount:"0"}},payments:[{status:"captured",amount:"1500"}]};
  let value=transaction,adjustments=[];
  const provider={transaction:async()=>value,adjustments:async()=>adjustments};
  assert.equal((await inspectPayment(l.db,provider,config,"order",tx)).evidence,"completed_verified");
  value={...transaction,status:"draft"};assert.equal((await inspectPayment(l.db,provider,config,"order",tx)).evidence,"not_verified_completed");
  value={...transaction,custom_data:{po_order:"other"}};await assert.rejects(()=>inspectPayment(l.db,provider,config,"order",tx));
  value=transaction;adjustments=[{transaction_id:tx,action:"refund",status:"approved"}];assert.equal((await inspectPayment(l.db,provider,config,"order",tx)).evidence,"refund_or_dispute");
  adjustments=[{transaction_id:"other"}];await assert.rejects(()=>inspectPayment(l.db,provider,config,"order",tx));
  assert.equal(l.read("order").state,"awaiting_payment");
 }finally{l.close()}
});
