import {DatabaseSync,backup} from "node:sqlite";
import {lstatSync,realpathSync,existsSync,mkdirSync,renameSync,rmSync} from "node:fs";
import {join,isAbsolute,resolve,dirname} from "node:path";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
const must=(v,m)=>{if(!v)throw Error(m)};
export async function snapshot(source,destination){
 must(isAbsolute(source)&&isAbsolute(destination)&&source!==destination,"Absolute distinct paths required");
 must(lstatSync(source).isFile()&&realpathSync(source)===source&&!existsSync(destination),"Invalid backup paths");
 const db=new DatabaseSync(source,{readOnly:true}),temp=destination+".partial-"+randomUUID();
 try{
  db.exec("PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF");
  await backup(db,temp);
  const check=new DatabaseSync(temp,{readOnly:true});
  try{must(check.prepare("PRAGMA quick_check").all().every(r=>Object.values(r)[0]==="ok"),"Backup integrity failed");must(check.prepare("PRAGMA foreign_key_check").all().length===0,"Backup foreign keys failed")}finally{check.close()}
  must(!existsSync(destination),"Backup destination exists");renameSync(temp,destination);
 }finally{db.close();if(existsSync(temp))rmSync(temp,{force:true})}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const [dir,out]=process.argv.slice(2);
  must(process.argv.length===4&&isAbsolute(dir)&&isAbsolute(out),"Private paths required");
  const root=realpathSync(dir),dest=realpathSync(out);
  must(dirname(dest)===join(root,"backups"),"Backup must be in dedicated private subdirectory");
  const src=join(root,"live-orders.db");
  if(existsSync(src)){await snapshot(src,join(dest,"live-orders.db"));console.log("PASS - SQLITE SNAPSHOT INTEGRITY")}else console.log("INFO - no existing ledger");
 }catch{console.error("FAIL - private snapshot; existing database unchanged");process.exitCode=1}
}
