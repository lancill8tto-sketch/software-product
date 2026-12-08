import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {Ledger,sha} from "../ledger.mjs";
import {supportCase,enqueue} from "../operations.mjs";
import {reviewSnapshot} from "../operator-review.mjs";
const now=Date.parse("2026-12-08T11:00:00Z");
const tx="txn_"+"t".repeat(26),evt="evt_"+"e".repeat(26);
const auth={verified:true,ownerId:"private-owner",contactHash:"private-contact"};
const pdf=Buffer.from("%PDF-1.7 confidential-document");
function fixture(){
 const dir=mkdtempSync(join(tmpdir(),"po-operator-")),path=join(dir,"live-orders.db"),l=new Ledger(path,randomBytes(32));
 return {dir,path,l,close(){l.close();rmSync(dir,{recursive:true,force:true})}};
}
test("live WAL snapshot prioritizes cases and omits private payloads without changing state",()=>{
 const f=fixture(),{l,path}=f;
 try{
  const o={id:"order-1",analysisId:"private-analysis",ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),expiresAt:now+1800000,deliveryUntil:now+86400000,legalReceipt:{acceptedAt:now}};
  l.reserve(o,pdf,{email:"private@example.invalid",text:"private-terms"});l.bind(o.id,tx);
  l.event(o.id,"completed-fixture","complete",now);
  const c=supportCase(l,o.id,auth,"complaint",now-1000),w=supportCase(l,o.id,auth,"withdrawal",now);
  enqueue(l,{event_id:evt,event_type:"transaction.completed",data:{id:tx}},now);
  l.db.prepare("UPDATE po_inbox SET state='review',attempts=5 WHERE id=?").run(evt);
  l.db.prepare("UPDATE po_receipts SET state='review' WHERE order_id=?").run(o.id);
  const before=JSON.stringify(l.db.prepare("SELECT * FROM orders").all());
  const s=reviewSnapshot(path,now);
  assert.equal(s.mode,"READ_ONLY_OPERATOR_TRIAGE");
  assert.deepEqual(s.queues.support.map(x=>x.reference),[w.id,c.id]);
  assert.equal(s.queues.notifications[0].event_id,evt);assert.equal(s.queues.receipts[0].state,"review");
  assert.deepEqual(s.totals,{confirmations:0,support:2,notifications:1,receipts:1,orders:0});
  assert.doesNotMatch(JSON.stringify(s),/private-owner|private-contact|private-analysis|private@example|private-terms|confidential-document|token_hash|payload/);
  assert.equal(JSON.stringify(l.db.prepare("SELECT * FROM orders").all()),before);
  assert.equal(l.db.prepare("SELECT state FROM po_receipts").get().state,"review");
  assert.equal(l.db.prepare("SELECT state FROM po_inbox").get().state,"review");
 }finally{f.close()}
});
test("empty ledger is an empty report and missing file is never created",()=>{
 const f=fixture();try{
  assert.deepEqual(reviewSnapshot(f.path,now).totals,{confirmations:0,support:0,notifications:0,receipts:0,orders:0});
  const missing=join(f.dir,"missing","live-orders.db");assert.throws(()=>reviewSnapshot(missing,now));assert.equal(existsSync(missing),false);
  assert.throws(()=>reviewSnapshot("live-orders.db",now));
 }finally{f.close()}
});
test("unknown checkout outcomes stay visible and no future retry is classified as due",()=>{
 const f=fixture();try{
  const {l}=f;
  for(const id of ["one","two"]){const o={id,analysisId:id,ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),expiresAt:now+1800000,deliveryUntil:now+86400000};l.reserve(o,pdf);}
  l.hold("one");enqueue(l,{event_id:evt,event_type:"transaction.completed",data:{id:tx}},now+60000);
  const r=reviewSnapshot(f.path,now);assert.equal(r.totals.orders,2);assert.equal(r.totals.notifications,0);assert.deepEqual(r.queues.orders.map(x=>x.state),["manual_review","creating"]);
 }finally{f.close()}
});
test("bounded lists report full counts without hiding queue size",()=>{
 const f=fixture();try{
  const l=f.l,o={id:"order",analysisId:"analysis",ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),expiresAt:now+1800000,deliveryUntil:now+86400000};l.reserve(o,pdf);
  for(let i=0;i<105;i++){const e="evt_"+String(i).padStart(26,"0");enqueue(l,{event_id:e,event_type:"transaction.completed",data:{id:tx}},now)}
  const r=reviewSnapshot(f.path,now);assert.equal(r.totals.notifications,105);assert.equal(r.queues.notifications.length,100);
 }finally{f.close()}
});

test("triage includes active P06E cases and unresolved acknowledgements",()=>{
 const f=fixture();try{
  const {l,path}=f;
  const o={id:"case-order",analysisId:"case-analysis",ownerId:auth.ownerId,contactHash:auth.contactHash,reportHash:sha(pdf),expiresAt:now+1800000,deliveryUntil:now+86400000};
  l.reserve(o,pdf);
  const c=supportCase(l,o.id,{...auth,email:"private@example.invalid"},"refund",now,{notify:true});
  l.db.prepare("UPDATE po_support SET state='in_review' WHERE id=?").run(c.id);
  l.db.prepare("UPDATE po_support_ack SET state='review' WHERE case_id=?").run(c.id);
  const r=reviewSnapshot(path,now);
  assert.equal(r.totals.support,1);assert.equal(r.totals.confirmations,1);
  assert.equal(r.queues.support[0].state,"in_review");assert.equal(r.queues.support[0].confirmation,"review");
  assert.equal(r.queues.confirmations[0].case_id,c.id);
  assert.doesNotMatch(JSON.stringify(r),/private@example|payload|private-contact/);
  assert.equal(l.db.prepare("SELECT state FROM po_support_ack").get().state,"review");
 }finally{f.close()}
});
