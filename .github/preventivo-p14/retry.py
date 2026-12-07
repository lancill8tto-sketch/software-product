import concurrent.futures,datetime,hashlib,importlib.util,io,json,pathlib,re,sys,urllib.parse as u,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("acquire",ROOT/"preventivo-ok/laboratorio/tools/acquire_national.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
cfg=json.loads(pathlib.Path(__file__).with_name("retry-plan.json").read_text())
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
assert len(cfg["territories"])==13 and not set(cfg["already_acquired"]) & {t["id"] for t in cfg["territories"]}
def detect(data,expected):
 if expected=="auto":
  if data.startswith(b"%PDF-"):expected="pdf"
  elif data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):expected="xls"
  elif data.startswith(b"PK"):
   with zipfile.ZipFile(io.BytesIO(data)) as z:
    expected="xlsx" if "xl/workbook.xml" in z.namelist() else "ods" if "mimetype" in z.namelist() and "content.xml" in z.namelist() else "zip"
  elif data.lstrip().startswith(b"<?xml"):expected="xml"
  else:raise ValueError("Format unrecognized; not a verified catalog")
 if expected=="ods":
  info=a.inspect(data,"zip")
  with zipfile.ZipFile(io.BytesIO(data)) as z:
   if "mimetype" not in z.namelist() or z.getinfo("mimetype").file_size>100 or z.read("mimetype")!=b"application/vnd.oasis.opendocument.spreadsheet":raise ValueError("Invalid ODS")
  info["format"]="ods"
 elif expected=="xml":
  if not data.lstrip().startswith(b"<?xml") or re.search(br"<!DOCTYPE|<!ENTITY",data,re.I):raise ValueError("XML not accepted")
  info={"format":"xml","scope":"syntax not fully parsed"}
 else:info=a.inspect(data,expected)
 return expected,info
def acquire(t,item,index,fallback=False):
 url,fmt,label=item;row={"url":url,"requested_format":fmt,"label":label,"fallback":fallback}
 try:
  raw,final,typ=a.fetch(url);ext,info=detect(raw,fmt)
  folder=out/"raw"/t["id"];folder.mkdir(parents=True,exist_ok=True)
  name=f"{index:02d}.{ext}";(folder/name).write_bytes(raw)
  row.update(status="acquired_candidate",format=ext,final_url=final,content_type=typ,sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),file=f"{t['id']}/{name}",inspection=info)
 except Exception as e:row.update(status="failed",error=str(e)[:250])
 return row
def run(t):
 r={"id":t["id"],"source":t["source"],"approval":"not_approved","results":[],"discovery":[]}
 for i,item in enumerate(t["files"],1):r["results"].append(acquire(t,item,i))
 if t.get("fallback") and not any(x["status"]=="acquired_candidate" for x in r["results"]):
  for i,item in enumerate(t["fallback"],len(t["files"])+1):r["results"].append(acquire(t,item,i,True))
 if not t["files"]:
  for page in [t["source"],*t.get("pages",[])]:
   try:
    data,final,_=a.fetch(page,6*1024*1024);parser=a.Links(final);parser.feed(data.decode("utf-8",errors="replace"));r["discovery"].append({"page":final,"links":parser.links[:150]})
   except Exception as e:r["discovery"].append({"page":page,"error":str(e)[:250]})
  # Only direct structured attachments explicitly labelled as 2026 price lists,
  # on the institution's own host, excluding unrelated analyses, acts and older editions.
  candidates={}
  for p in r["discovery"]:
   for l in p.get("links",[]):
    s=l["label"]+" "+l["url"];path=u.urlsplit(l["url"]).path.lower();host=u.urlsplit(l["url"]).hostname or ""
    if not any(host==d or host.endswith("."+d) for d in ["regione.abruzzo.it","regione.basilicata.it","regione.campania.it","regione.piemonte.it","provincia.tn.it"]):continue
    if not re.search(r"2026",s) or not re.search(r"prezz|elenco|tariff",s,re.I) or re.search(r"analisi|metodolog|deliber|transcodific|202[0-5]",l["label"],re.I):continue
    m=re.search(r"\.(xlsx|xls|ods|xml|zip)(?:$|/)",path)
    if m:candidates[l["url"]]=[l["url"],m.group(1),l["label"]]
  for i,item in enumerate(list(candidates.values())[:6],1):r["results"].append(acquire(t,item,i))
 ok=[x for x in r["results"] if x["status"]=="acquired_candidate"]
 if not ok:r["status"]="needs_download"
 elif t.get("historical"):r["status"]="historical_candidate_validity_unverified"
 elif t.get("unverified_scope") or not t["files"] or any(x["fallback"] for x in ok) or len(ok)!=len(t["files"]):r["status"]="partial_candidate_scope_unverified"
 else:r["status"]="acquired_candidate"
 return r
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(run,cfg["territories"]))
report={"schema":1,"checked_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"previous_run":cfg["previous_run"],"previously_acquired":cfg["already_acquired"],"territories":rows,"approved":0}
(out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
for r in rows:
 print(r["id"],r["status"],"files",sum(x["status"]=="acquired_candidate" for x in r["results"]),";",";".join(x.get("error","") for x in r["results"]+r["discovery"]))
print("NEW_ACQUIRED_CANDIDATES",sum(r["status"]=="acquired_candidate" for r in rows),"PARTIAL_OR_HISTORICAL",sum(r["status"] in ("partial_candidate_scope_unverified","historical_candidate_validity_unverified") for r in rows),"APPROVED 0/21")
