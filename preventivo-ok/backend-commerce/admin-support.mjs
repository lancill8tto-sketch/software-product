// P06E administrative operations; private host only. No HTTP routes or provider calls.
// Access is governed by the server's OS permissions. Audit is append-only through this tool,
// not tamper-proof against a database administrator. Never place the database in the web root.
import {DatabaseSync} from "node:sqlite";
import {userInfo} from "node:os";
import {lstatSync,realpathSync} from "node:fs";
import {isAbsolute,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const must=(v,m)=>{if(!v)throw Error(m)};
const caseId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const transitions=new Map([
 ["open:in_review",new Set(["assigned"])],
 ["in_review:closed",new Set(["response_recorded","duplicate_reviewed"])],
 ["closed:in_review",new Set(["reopened"])]
]);
const queries={
 cases:"SELECT s.id,s.kind,s.created,s.state,coalesce(a.state,'not_requested') confirmation FROM po_support s LEFT JOIN po_support_ack a ON a.case_id=s.id WHERE s.state<>'closed' ORDER BY s.created,s.id LIMIT ?",
 confirmations:"SELECT case_id,state,updated FROM po_support_ack WHERE state='review' ORDER BY updated,case_id LIMIT ?",
 receipts:"SELECT order_id,state,updated FROM po_receipts WHERE state='review' ORDER BY updated,order_id LIMIT ?",
 events:"SELECT id,kind,state,attempts,due FROM po_inbox WHERE state='review' ORDER BY due,id LIMIT ?",
 orders:"SELECT id,state,expires FROM orders WHERE state IN ('manual_review','late_payment_review','creating') ORDER BY expires,id LIMIT ?"
};
export function adminReport(db,limit=100){
 must(Number.isInteger(limit)&&limit>=1&&limit<=500,"Invalid report limit");
 return Object.fromEntries(Object.entries(queries).map(([name,sql])=>{
  const rows=db.prepare(sql).all(limit+1);return [name,{truncated:rows.length>limit,items:rows.slice(0,limit)}]
 }));
}
export function adminHistory(db,id,limit=100){
 must(caseId(id)&&Number.isInteger(limit)&&limit>=1&&limit<=500,"Invalid history request");
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='po_support_audit'").get())return {items:[],truncated:false};
 const rows=db.prepare("SELECT seq,case_id,previous_state,next_state,reason,actor,at FROM po_support_audit WHERE case_id=? ORDER BY seq DESC LIMIT ?").all(id,limit+1);
 return {items:rows.slice(0,limit),truncated:rows.length>limit};
}
export function adminTransition(db,{id,expected,next,reason,actor,now=Date.now()}){
 must(caseId(id)&&transitions.get(expected+":"+next)?.has(reason),"Invalid administrative transition");
 must(typeof actor==="string"&&actor.length>0&&actor.length<=256&&!/[\x00-\x1f\x7f]/.test(actor)&&Number.isSafeInteger(now)&&now>=0,"Invalid audit metadata");
 db.exec("BEGIN IMMEDIATE");
 try{
  db.exec("CREATE TABLE IF NOT EXISTS po_support_audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,case_id TEXT NOT NULL REFERENCES po_support(id),previous_state TEXT NOT NULL,next_state TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL)");
  const c=db.prepare("SELECT state,created FROM po_support WHERE id=?").get(id);
  must(c&&c.state===expected&&now>=c.created,"Case unavailable or stale state");
  const latest=db.prepare("SELECT at FROM po_support_audit WHERE case_id=? ORDER BY seq DESC LIMIT 1").get(id);
  must(!latest||now>=latest.at,"Audit clock moved backwards");
  must(db.prepare("UPDATE po_support SET state=? WHERE id=? AND state=?").run(next,id,expected).changes===1,"Case unavailable or stale state");
  db.prepare("INSERT INTO po_support_audit(case_id,previous_state,next_state,reason,actor,at) VALUES(?,?,?,?,?,?)").run(id,expected,next,reason,actor,now);
  db.exec("COMMIT");return {id,previous:expected,state:next,reason,at:now,financialAction:false};
 }catch(e){db.exec("ROLLBACK");throw e}
}
// Run as the authorized server OS account, using its existing private directory.
// report/history never create or modify a database. transition updates only case state and audit.
function cli(){
 const [cmd,...args]=process.argv.slice(2);
 must((cmd==="report"&&args.length===0)||(cmd==="history"&&args.length===1)||(cmd==="transition"&&args.length===4),"Usage: admin-support.mjs report | history CASE | transition CASE EXPECTED NEXT REASON");
 const dir=process.env.PO_PRIVATE_DIR;must(dir&&isAbsolute(dir),"Private server directory required");
 const root=realpathSync(dir),file=join(root,"live-orders.db"),st=lstatSync(file);
 must(st.isFile()&&!st.isSymbolicLink()&&realpathSync(file)===file,"Existing private ledger required");
 const db=new DatabaseSync(file,{readOnly:cmd!=="transition"});
 try{
  db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;");
  const out=cmd==="report"?adminReport(db):cmd==="history"?adminHistory(db,args[0]):adminTransition(db,{id:args[0],expected:args[1],next:args[2],reason:args[3],actor:userInfo().username});
  console.log(JSON.stringify(out,null,2));
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{cli()}catch{console.error("PREVENTIVO OK — operazione amministrativa non eseguita; verificare argomenti, autorizzazioni e stato della pratica.");process.exitCode=1}
}
