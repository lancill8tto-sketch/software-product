import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from "node:crypto";
import {validEvent,validTransaction} from "./paddle.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const kinds=new Set(["transaction.completed","adjustment.created","adjustment.updated"]);
export function seal(key,scope,value){const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(Buffer.from(scope));return Buffer.concat([iv,c.update(JSON.stringify(value),"utf8"),c.final(),c.getAuthTag()])}
export function unseal(key,scope,raw){const b=Buffer.from(raw),d=createDecipheriv("aes-256-gcm",key,b.subarray(0,12));d.setAAD(Buffer.from(scope));d.setAuthTag(b.subarray(-16));return JSON.parse(Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString("utf8"))}
export function receiptPayload(order,bundle,email){
 must(order.legalReceipt?.bundleHash===bundle?.bundleHash&&typeof email==="string"&&email.length<=254,"Missing verified confirmation details");
 const text=["PREVENTIVO OK — conferma contrattuale","Ordine: "+order.id,"Prezzo: 15,00 EUR IVA inclusa, acquisto singolo.","Accettazione: "+new Date(order.legalReceipt.acceptedAt).toISOString(),"Versione: "+bundle.version,"Rapporto disponibile fino a: "+new Date(order.deliveryUntil).toISOString(),"Accedi con la stessa email verificata e il riferimento ordine su https://myticssolution.com/preventivo-ok/","Recesso e rimborsi: https://paddle.net/ (restano salvi i diritti di legge).",order.sourceAttribution||"",order.sourceReceipt?.noticeText||"","CONDIZIONI",bundle.terms,"INFORMATIVA PRIVACY",bundle.privacy].join("\n\n");
 return {email,text};
}
export function initializeOps(db){
 db.exec("CREATE TABLE IF NOT EXISTS po_receipts(order_id TEXT PRIMARY KEY REFERENCES orders(id), payload BLOB, state TEXT NOT NULL, updated INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS po_inbox(id TEXT PRIMARY KEY, kind TEXT NOT NULL, object_id TEXT NOT NULL, tx TEXT, state TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS po_support(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL, UNIQUE(order_id,kind));");
 db.exec("CREATE TABLE IF NOT EXISTS po_support_ack(case_id TEXT PRIMARY KEY REFERENCES po_support(id), payload BLOB, state TEXT NOT NULL, updated INTEGER NOT NULL); UPDATE po_support_ack SET state='review' WHERE state='sending'");
 db.exec("CREATE TABLE IF NOT EXISTS po_message_refs(scope TEXT NOT NULL, object_id TEXT NOT NULL, message_ref BLOB NOT NULL, accepted INTEGER NOT NULL, PRIMARY KEY(scope,object_id))");
 // A crash during dispatch is ambiguous: do not automatically send a duplicate confirmation.
 db.exec("UPDATE po_receipts SET state='review' WHERE state='sending'; UPDATE po_inbox SET state='pending' WHERE state='processing'");
}
export function reserveReceipt(ledger,order,payload,now){ledger.db.prepare("INSERT INTO po_receipts VALUES(?,?,'waiting',?)").run(order.id,seal(ledger.key,"receipt:"+order.id,payload),now)}
export function enqueue(ledger,e,now){
 must(validEvent(e?.event_id)&&kinds.has(e.event_type),"Unsupported event");
 const tx=e.event_type==="transaction.completed"?e.data?.id:e.data?.transaction_id,obj=e.data?.id;
 must(validTransaction(tx)&&(e.event_type==="transaction.completed"?obj===tx:typeof obj==="string"&&/^adj_[a-z0-9]{26}$/.test(obj)),"Invalid event reference");
 const db=ledger.db;
 return ledger.atomic(()=>{const old=db.prepare("SELECT kind,object_id,tx FROM po_inbox WHERE id=?").get(e.event_id);if(old){must(old.kind===e.event_type&&old.object_id===obj&&old.tx===tx,"Event ID conflict");return false}must(db.prepare("SELECT count(*) n FROM po_inbox WHERE state IN ('pending','processing','review')").get().n<10000,"Notification queue full");db.prepare("INSERT INTO po_inbox(id,kind,object_id,tx,state,due) VALUES(?,?,?,?,'pending',?)").run(e.event_id,e.event_type,obj,tx,now);return true});
}
const supportLabels={withdrawal:"Recesso",refund:"Rimborso",delivery:"Problema di consegna",complaint:"Reclamo"};
export function supportCase(ledger,id,auth,kind,now,{notify=false}={}){
 must(Object.hasOwn(supportLabels,kind)&&auth?.verified===true,"Invalid request");
 if(notify)must(typeof auth.email==="string"&&auth.email.length<=254&&auth.email.includes("@"),"Verified email required");
 return ledger.atomic(()=>{const o=ledger.read(id);must(o&&o.ownerId===auth.ownerId&&o.contactHash===auth.contactHash,"Order unavailable");
 let item=ledger.db.prepare("SELECT id,state,created FROM po_support WHERE order_id=? AND kind=?").get(id,kind);
 if(!item){item={id:randomUUID(),state:"open",created:now};ledger.db.prepare("INSERT INTO po_support VALUES(?,?,?,?,'open')").run(item.id,id,kind,now)}
 let ack=ledger.db.prepare("SELECT state FROM po_support_ack WHERE case_id=?").get(item.id);
 if(notify&&!ack){const payload={email:auth.email,subject:"PREVENTIVO OK - ricezione richiesta",text:["PREVENTIVO OK — conferma di ricezione","Pratica: "+item.id,"Ordine: "+id,"Tipo: "+supportLabels[kind],"Ricevuta il: "+new Date(item.created).toISOString(),"Abbiamo ricevuto la tua comunicazione. Questa conferma non costituisce approvazione o esecuzione di un rimborso e non limita i tuoi diritti.","Consulta la pratica con la stessa email verificata su https://myticssolution.com/preventivo-ok/"].join("\n\n")};ledger.db.prepare("INSERT INTO po_support_ack VALUES(?,?,'waiting',?)").run(item.id,seal(ledger.key,"support:"+item.id,payload),now);ack={state:"waiting"}}
 return {id:item.id,state:item.state,created:item.created,confirmation:ack?.state||"not_requested"}});
}
export function supportSummary(ledger,id,auth){const o=ledger.read(id);must(o&&auth?.verified===true&&o.ownerId===auth.ownerId&&o.contactHash===auth.contactHash,"Order unavailable");return ledger.db.prepare("SELECT s.id,s.kind,s.created,s.state,coalesce(a.state,'not_requested') confirmation FROM po_support s LEFT JOIN po_support_ack a ON a.case_id=s.id WHERE s.order_id=? ORDER BY s.created,s.id").all(id)}
function recordDispatch(ledger,scope,id,messageId,now){
 must(typeof messageId==="string"&&messageId.length>0&&messageId.length<=512&&!/[\x00-\x1f\x7f]/.test(messageId),"Invalid provider message reference");
 const table=scope==="receipt"?"po_receipts":"po_support_ack",field=scope==="receipt"?"order_id":"case_id";
 ledger.atomic(()=>{
  ledger.db.prepare("INSERT INTO po_message_refs VALUES(?,?,?,?)").run(scope,id,seal(ledger.key,"message:"+scope+":"+id,messageId),now);
  must(ledger.db.prepare("UPDATE "+table+" SET state='sent',payload=NULL,updated=? WHERE "+field+"=? AND state='sending'").run(now,id).changes===1,"Dispatch state changed");
 });
}
export class Operations{
 constructor({ledger,processEvent,sendReceipt,clock=Date.now,enabled=false}){Object.assign(this,{ledger,processEvent,sendReceipt,clock,enabled,busy:false})}
 async tick(){
  if(!this.enabled||this.busy)return;this.busy=true;const db=this.ledger.db;
  try{
   for(let i=0;i<5;i++){
    const now=this.clock(),j=db.prepare("SELECT * FROM po_inbox WHERE state='pending' AND due<=? ORDER BY due,id LIMIT 1").get(now);if(!j)break;
    if(db.prepare("UPDATE po_inbox SET state='processing',attempts=attempts+1 WHERE id=? AND state='pending'").run(j.id).changes!==1)continue;
    try{await this.processEvent({event_id:j.id,event_type:j.kind,data:{id:j.object_id,transaction_id:j.tx}},now);db.prepare("UPDATE po_inbox SET state='done' WHERE id=?").run(j.id)}
    catch{db.prepare("UPDATE po_inbox SET state=?,due=? WHERE id=?").run(j.attempts+1>=5?"review":"pending",this.clock()+Math.min(3600000,60000*2**j.attempts),j.id);console.warn("PREVENTIVO OK — verifica notifica necessaria")}
   }
   for(let i=0;i<5;i++){
    const j=db.prepare("SELECT r.order_id,r.payload FROM po_receipts r JOIN orders o ON o.id=r.order_id WHERE r.state='waiting' AND o.state IN ('paid','delivered') ORDER BY r.updated LIMIT 1").get();if(!j)break;
    if(db.prepare("UPDATE po_receipts SET state='sending',updated=? WHERE order_id=? AND state='waiting'").run(this.clock(),j.order_id).changes!==1)continue;
    try{const x=unseal(this.ledger.key,"receipt:"+j.order_id,j.payload);const messageId=await this.sendReceipt(x);recordDispatch(this.ledger,"receipt",j.order_id,messageId,this.clock())}
    catch{db.prepare("UPDATE po_receipts SET state='review',updated=? WHERE order_id=?").run(this.clock(),j.order_id);console.warn("PREVENTIVO OK — conferma contrattuale da verificare")}
   }
   for(let i=0;i<5;i++){
    const j=db.prepare("SELECT case_id,payload FROM po_support_ack WHERE state='waiting' ORDER BY updated,case_id LIMIT 1").get();if(!j)break;
    if(db.prepare("UPDATE po_support_ack SET state='sending',updated=? WHERE case_id=? AND state='waiting'").run(this.clock(),j.case_id).changes!==1)continue;
    try{const x=unseal(this.ledger.key,"support:"+j.case_id,j.payload);const messageId=await this.sendReceipt(x);recordDispatch(this.ledger,"support",j.case_id,messageId,this.clock())}
    catch{db.prepare("UPDATE po_support_ack SET state='review',updated=? WHERE case_id=?").run(this.clock(),j.case_id);console.warn("PREVENTIVO OK — conferma assistenza da verificare")}
   }
  }finally{this.busy=false}
 }
}
