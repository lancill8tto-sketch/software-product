import concurrent.futures,datetime,hashlib,importlib.util,io,json,pathlib,sys,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("acquire",ROOT/"preventivo-ok/laboratorio/tools/acquire_national.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
cfg=json.loads(pathlib.Path(__file__).with_name("fallback-plan.json").read_text())
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
def inspect(data,fmt):
 if fmt!="ods":return a.inspect(data,fmt)
 info=a.inspect(data,"zip")
 with zipfile.ZipFile(io.BytesIO(data)) as z:
  if "mimetype" not in z.namelist() or z.getinfo("mimetype").file_size>100 or z.read("mimetype")!=b"application/vnd.oasis.opendocument.spreadsheet" or "content.xml" not in z.namelist():raise ValueError("Invalid ODS")
 info["format"]="ods"
 return info
def run(t):
 r={"id":t["id"],"kind":t["kind"],"approval":"not_approved","results":[],"note":t.get("note")}
 for n,(url,fmt,label,source) in enumerate(t["files"],1):
  x={"url":url,"source_page":source,"format":fmt,"label":label}
  try:
   data,final,typ=a.fetch(url);info=inspect(data,fmt)
   # No extracted executable content. All files remain in review-only artifact.
   folder=out/"raw"/t["id"];folder.mkdir(parents=True,exist_ok=True)
   name=f"{n:02d}.{fmt}";(folder/name).write_bytes(data)
   x.update(status="downloaded_unverified",bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),final_url=final,content_type=typ,file=f"{t['id']}/{name}",inspection=info)
  except Exception as e:x.update(status="failed",error=str(e)[:250])
  r["results"].append(x)
 r["status"]="candidate_copy_acquired" if t["kind"] in ("mirror","converted") and r["results"] and r["results"][0]["status"]=="downloaded_unverified" else "evidence_acquired" if t["kind"]=="evidence_only" and any(x["status"]=="downloaded_unverified" for x in r["results"]) else "still_missing_or_unverified"
 return r
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(run,cfg["territories"]))
report={"schema":1,"checked_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"territories":rows,"approved":0}
(out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
for r in rows:print(r["id"],r["status"],"files",sum(x["status"]=="downloaded_unverified" for x in r["results"]),";",";".join(x.get("error","") for x in r["results"]))
print("SIX_MISSING_COPIES_ACQUIRED",sum(r["status"]=="candidate_copy_acquired" for r in rows),"/6; APPROVED 0/21")
