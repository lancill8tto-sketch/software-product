// Local operator triage only. Never import the LIVE runtime or open a network connection.
import {DatabaseSync} from "node:sqlite";
import {lstatSync} from "node:fs";
import {isAbsolute,resolve,basename} from "node:path";
import {pathToFileURL} from "node:url";
const LIMIT=100;
export function reviewSnapshot(path,now=Date.now()){
 if(typeof path!=="string"||!isAbsolute(path)||basename(path)!=="live-orders.db"||!lstatSync(path).isFile()||!Number.isSafeInteger(now)||now<0)throw Error("Invalid private ledger");
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN");
  const count=(table)=>db.prepare("SELECT state,count(*) AS total FROM "+table+" GROUP BY state ORDER BY state").all();
  const support=db.prepare("SELECT s.id AS reference,s.order_id,s.kind,s.created,s.state,coalesce(a.state,'not_requested') AS confirmation,o.state AS order_state,o.tx AS transaction_id FROM po_support s JOIN orders o ON o.id=s.order_id LEFT JOIN po_support_ack a ON a.case_id=s.id WHERE s.state IN ('open','in_review') ORDER BY CASE s.kind WHEN 'withdrawal' THEN 0 WHEN 'refund' THEN 1 ELSE 2 END,s.created,s.id LIMIT ?").all(LIMIT);
  const notifications=db.prepare("SELECT id AS event_id,kind,object_id,tx AS transaction_id,state,attempts,due FROM po_inbox WHERE state='review' OR (state='pending' AND due<=?) ORDER BY CASE state WHEN 'review' THEN 0 ELSE 1 END,due,id LIMIT ?").all(now,LIMIT);
  const receipts=db.prepare("SELECT r.order_id,r.state,r.updated,o.tx AS transaction_id FROM po_receipts r JOIN orders o ON o.id=r.order_id WHERE r.state IN ('review','sending') OR (r.state='waiting' AND o.state IN ('paid','delivered')) ORDER BY CASE r.state WHEN 'review' THEN 0 ELSE 1 END,r.updated,r.order_id LIMIT ?").all(LIMIT);
  const orders=db.prepare("SELECT id AS order_id,tx AS transaction_id,state,expires AS checkout_expires FROM orders WHERE state IN ('creating','manual_review','late_payment_review') ORDER BY expires,id LIMIT ?").all(LIMIT);
  const confirmations=db.prepare("SELECT case_id,state,updated FROM po_support_ack WHERE state IN ('review','sending') ORDER BY updated,case_id LIMIT ?").all(LIMIT);
  const totals={confirmations:db.prepare("SELECT count(*) n FROM po_support_ack WHERE state IN ('review','sending')").get().n,support:db.prepare("SELECT count(*) n FROM po_support WHERE state IN ('open','in_review')").get().n,notifications:db.prepare("SELECT count(*) n FROM po_inbox WHERE state='review' OR (state='pending' AND due<=?)").get(now).n,receipts:db.prepare("SELECT count(*) n FROM po_receipts r JOIN orders o ON o.id=r.order_id WHERE r.state IN ('review','sending') OR (r.state='waiting' AND o.state IN ('paid','delivered'))").get().n,orders:db.prepare("SELECT count(*) n FROM orders WHERE state IN ('creating','manual_review','late_payment_review')").get().n};
  const result={mode:"READ_ONLY_OPERATOR_TRIAGE",asOf:new Date(now).toISOString(),limitPerQueue:LIMIT,counts:{orders:count("orders"),support:count("po_support"),notifications:count("po_inbox"),receipts:count("po_receipts"),confirmations:count("po_support_ack")},totals,queues:{support,notifications,receipts,orders,confirmations}};
  db.exec("COMMIT");return result;
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==3)throw Error("Expected one absolute private database path");
  console.log(JSON.stringify(reviewSnapshot(process.argv[2]),null,2));
 }catch{console.error("PREVENTIVO OK: lettura non riuscita; verificare percorso, permessi, schema e disponibilita del database.");process.exitCode=1}
}
