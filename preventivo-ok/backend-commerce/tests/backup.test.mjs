import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,existsSync,realpathSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {snapshot} from "../backup-private.mjs";
test("consistent SQLite backup includes committed WAL and never overwrites",async()=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),"po-backup-"))),src=join(dir,"live-orders.db"),dest=join(dir,"snapshot.db");
 const db=new DatabaseSync(src);
 try{
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE sample(id INTEGER PRIMARY KEY, value TEXT); INSERT INTO sample VALUES(1,'fixture')");
  await snapshot(src,dest);
  const copy=new DatabaseSync(dest,{readOnly:true});
  try{assert.equal(copy.prepare("SELECT value FROM sample").get().value,"fixture")}finally{copy.close()}
  await assert.rejects(()=>snapshot(src,dest));
  await assert.rejects(()=>snapshot(join(dir,"missing.db"),join(dir,"new.db")));
  assert.equal(existsSync(join(dir,"missing.db")),false);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
