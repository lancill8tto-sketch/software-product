"""Read-only institutional catalog validation. Metadata only; no automatic approval."""
import csv, io, json, hashlib, pathlib, concurrent.futures, zipfile, re, datetime as dt
from refresh import fetch, inspect
import openpyxl, xlrd
from pypdf import PdfReader
from defusedxml.ElementTree import fromstring
ROOT=pathlib.Path(__file__).resolve().parents[2]
state=json.loads((ROOT/"preventivo-ok/catalog-status.json").read_text())
plan=json.loads((ROOT/".github/preventivo-refresh/plan.json").read_text())
def header(values):
 return [str(v).strip()[:100] for v in values if v is not None and str(v).strip()]
def profile_rows(rows):
 count=0; samples=[]; widths=set()
 for r in rows:
  vals=header(r)
  if not vals:continue
  count+=1
  if count<=10: samples.append(vals[:20])
  widths.add(len(vals))
  if count>=2000000:raise ValueError("Row limit")
 return {"nonempty_rows":count,"first_nonempty_rows":samples,"column_counts":sorted(widths)[:40]}
def structure(raw,fmt,depth=0):
 if depth>1:raise ValueError("Nested archive not examined")
 if fmt=="xlsx":
  w=openpyxl.load_workbook(io.BytesIO(raw),read_only=True,data_only=True,keep_links=False)
  try:return {"sheets":[{"name":s.title,**profile_rows(s.iter_rows(values_only=True))} for s in w.worksheets]}
  finally:w.close()
 if fmt=="xls":
  w=xlrd.open_workbook(file_contents=raw,on_demand=True)
  try:return {"sheets":[{"name":s.name,**profile_rows(s.row_values(i) for i in range(s.nrows))} for s in w.sheets()]}
  finally:w.release_resources()
 if fmt=="pdf":
  p=PdfReader(io.BytesIO(raw));return {"pages":len(p.pages),"sample_text_available":bool(p.pages and (p.pages[0].extract_text() or "").strip())}
 if fmt=="xml":
  root=fromstring(raw);return {"root":root.tag,"elements":sum(1 for _ in root.iter())}
 if fmt=="ods":
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   root=fromstring(z.read("content.xml"))
   ns="{urn:oasis:names:tc:opendocument:xmlns:table:1.0}"
   return {"sheets":[{"name":t.get(ns+"name"),"stored_rows":sum(1 for _ in t.iter(ns+"table-row"))} for t in root.iter(ns+"table")]}
 if fmt=="csv":
  for enc in ["utf-8-sig","cp1252"]:
   try:s=raw.decode(enc);break
   except UnicodeDecodeError:continue
  dialect=csv.Sniffer().sniff(s[:8192],delimiters=";,\t|")
  return profile_rows(csv.reader(io.StringIO(s),dialect))
 if fmt=="zip":
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   members=[]
   for m in z.infolist():
    if m.is_dir():continue
    ext=pathlib.PurePosixPath(m.filename).suffix.lower().strip(".")
    entry={"name":m.filename,"bytes":m.file_size}
    if ext in ("xls","xlsx","ods","csv","xml"):
     try:entry["structure"]=structure(z.read(m),ext,depth+1)
     except Exception as e:entry["error"]=type(e).__name__
    members.append(entry)
   return {"members":members}
 raise ValueError("Unsupported format")
def run(t):
 observations=[x for x in t.get("latest_downloads",[]) if x.get("kind")=="institutional"]
 # Explicit new Abruzzo candidate, not claimed downloaded.
 if t["id"]=="abruzzo":
  observations += plan["territories"][0]["primary"] if plan["territories"][0]["id"]=="abruzzo" else next(x["primary"] for x in plan["territories"] if x["id"]=="abruzzo")
 rows=[]
 for x in observations:
  # Parse spreadsheet sources and archives; PDFs and XML already retrieved, inspect PDF structure only for PDF-only territories.
  if x["format"] in ("pdf","xml") and any(y["format"] in ("xls","xlsx","ods","zip") for y in observations):continue
  r={"url":x["url"],"format":x["format"],"expected_sha256":x.get("sha256")}
  try:
   raw,_=fetch(x["url"]);fmt=inspect(raw,x["format"]);r["sha256"]=hashlib.sha256(raw).hexdigest()
   r["same_hash"]=r["sha256"]==x.get("sha256") if x.get("sha256") else None
   r["structure"]=structure(raw,fmt);r["result"]="readable"
  except Exception as e:r["result"]="review";r["error"]=str(e)[:160]
  rows.append(r)
 return {"id":t["id"],"files":rows,"commercial_approved":False}
def main():
 selected=[t for t in state["territories"] if t["id"]=="abruzzo" or any(d.get("kind")=="institutional" for d in t.get("latest_downloads",[]))]
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(run,selected))
 # Strip actual cell text: only bounded schema hints and aggregate structural evidence, no price-list content in artifact.
 def redact(x):
  if isinstance(x,dict):return {k:redact(v) for k,v in x.items() if k!="first_nonempty_rows"}
  if isinstance(x,list):return [redact(v) for v in x]
  return x
 result={"checked_at":dt.datetime.now(dt.timezone.utc).isoformat(),"territories":redact(rows),"approved":0}
 pathlib.Path("/tmp/po-institutional-audit.json").write_text(json.dumps(result,ensure_ascii=False,indent=2))
 for t in rows:print(t["id"],"readable",sum(f["result"]=="readable" for f in t["files"]),"/",len(t["files"]),flush=True)
if __name__=="__main__":main()
