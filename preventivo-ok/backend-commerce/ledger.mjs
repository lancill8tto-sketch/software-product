import {DatabaseSync} from "node:sqlite";
import {initializeOps,reserveReceipt} from "./operations.mjs";
import {createHash,randomBytes,createCipheriv,createDecipheriv,timingSafeEqual} from "node:crypto";
const must=(v,m)=>{if(!v)throw Error(m)};
export const sha=x=>createHash("sha256").update(x).digest("hex");
export const token=()=>randomBytes(32).toString("base64url");
const eq=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export class Ledger{
 constructor(path,key){
  must(Buffer.isBuffer(key)&&key.length===32,"32-byte encryption key required");this.key=key;
  this.db=new DatabaseSync(path);this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;");
  this.db.exec("CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, tx TEXT UNIQUE, analysis TEXT UNIQUE NOT NULL, owner TEXT NOT NULL, contact TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB, iv BLOB, tag BLOB, token_hash TEXT, token_exp INTEGER, expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id));");
  if(!this.db.prepare("PRAGMA table_info(orders)").all().some(c=>c.name==="download_issues"))this.db.exec("ALTER TABLE orders ADD COLUMN download_issues INTEGER NOT NULL DEFAULT 0");
  initializeOps(this.db);
 }
 atomic(fn){this.db.exec("BEGIN IMMEDIATE");try{const r=fn();this.db.exec("COMMIT");return r}catch(e){this.db.exec("ROLLBACK");throw e}}
 read(id){const r=this.db.prepare("SELECT * FROM orders WHERE id=?").get(id);return r?{...JSON.parse(r.data),transactionId:r.tx,state:r.state,expiresAt:r.expires,ownerId:r.owner,contactHash:r.contact}:null}
 byTx(tx){const r=this.db.prepare("SELECT id FROM orders WHERE tx=?").get(tx);return r?this.read(r.id):null}
 reserve(o,pdf,confirmation=null){
  must(Buffer.isBuffer(pdf)&&pdf.length>=5&&pdf.length<=20*1024*1024&&pdf.subarray(0,5).toString()==="%PDF-","Invalid PDF");
  must(sha(pdf)===o.reportHash,"Report integrity mismatch");
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",this.key,iv);cipher.setAAD(Buffer.from(o.id+":"+o.reportHash));const encrypted=Buffer.concat([cipher.update(pdf),cipher.final()]);
  this.atomic(()=>{this.db.prepare("INSERT INTO orders(id,analysis,owner,contact,state,data,pdf,iv,tag,expires) VALUES(?,?,?,?,?,?,?,?,?,?)").run(o.id,o.analysisId,o.ownerId,o.contactHash,"creating",JSON.stringify(o),encrypted,iv,cipher.getAuthTag(),o.expiresAt);if(confirmation)reserveReceipt(this,o,confirmation,o.legalReceipt.acceptedAt)});
 }
 bind(id,tx){must(this.db.prepare("UPDATE orders SET tx=?,state='awaiting_payment' WHERE id=? AND state='creating'").run(tx,id).changes===1,"Invalid binding")}
 hold(id){this.db.prepare("UPDATE orders SET state='manual_review' WHERE id=? AND state='creating'").run(id)}
 event(id,eventId,kind,now){
  return this.atomic(()=>{const o=this.read(id);must(o,"Order missing");const prior=this.db.prepare("SELECT order_id FROM events WHERE id=?").get(eventId);if(prior){must(prior.order_id===id,"Event replay across orders");return o}
   let next=o.state;if(kind==="revoke")next="revoked";
   else if(kind==="complete"&&o.state==="awaiting_payment")next=now<=o.expiresAt?"paid":"late_payment_review";
   this.db.prepare("INSERT INTO events VALUES(?,?)").run(eventId,id);
   if(next==="revoked")this.db.prepare("UPDATE orders SET state=?,token_hash=NULL,token_exp=NULL,pdf=NULL,iv=NULL,tag=NULL WHERE id=?").run(next,id);
   else this.db.prepare("UPDATE orders SET state=? WHERE id=?").run(next,id);
   return this.read(id);
  });
 }
 issue(id,auth,now,recover=false){
  return this.atomic(()=>{const o=this.read(id);must(["paid","delivered"].includes(o?.state)&&o.ownerId===auth.ownerId&&o.contactHash===auth.contactHash&&now<=o.deliveryUntil,"Delivery forbidden");
   const t=token(),r=this.db.prepare("UPDATE orders SET token_hash=?,token_exp=?,download_issues=download_issues+1 WHERE id=? AND pdf IS NOT NULL AND download_issues<5 AND (token_hash IS NULL OR token_exp<=? OR ?=1)").run(sha(t),Math.min(now+15*60000,o.deliveryUntil),id,now,recover===true?1:0);must(r.changes===1,"Download unavailable or active token already issued");return t});
 }
 redeem(id,auth,t,now){
  return this.atomic(()=>{const o=this.read(id),r=this.db.prepare("SELECT pdf,iv,tag,token_hash,token_exp FROM orders WHERE id=?").get(id);
   must(["paid","delivered"].includes(o?.state)&&o.ownerId===auth.ownerId&&o.contactHash===auth.contactHash&&now<=o.deliveryUntil&&typeof t==="string"&&/^[A-Za-z0-9_-]{43}$/.test(t)&&r?.pdf&&r.token_exp>now&&eq(r.token_hash,sha(t)),"Download unavailable");
   const d=createDecipheriv("aes-256-gcm",this.key,r.iv);d.setAAD(Buffer.from(id+":"+o.reportHash));d.setAuthTag(r.tag);const pdf=Buffer.concat([d.update(r.pdf),d.final()]);must(sha(pdf)===o.reportHash,"Report integrity mismatch");
   this.db.prepare("UPDATE orders SET state='delivered',token_hash=NULL,token_exp=NULL WHERE id=?").run(id);return pdf});
 }
 purgeExpired(now){const n=this.db.prepare("UPDATE orders SET pdf=NULL,iv=NULL,tag=NULL,token_hash=NULL,token_exp=NULL WHERE pdf IS NOT NULL AND json_extract(data,'$.deliveryUntil')<=?").run(now).changes;if(n)this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');return n}
 close(){this.db.close()}
}
