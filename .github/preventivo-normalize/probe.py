import json,io,zipfile,hashlib,urllib.request, pathlib,csv,concurrent.futures, re
import openpyxl
P=pathlib.Path(__file__).with_name("pinned.json")
def fetch(f):
 with urllib.request.urlopen(urllib.request.Request(f["url"],headers={"User-Agent":"MYTICS-PreventivoOK/1.0"}),timeout=30) as r:
  if not r.geturl().startswith("https://"):raise ValueError("Non HTTPS")
  b=r.read(30*1024*1024+1)
 if len(b)>30*1024*1024 or hashlib.sha256(b).hexdigest()!=f["sha256"]:raise ValueError("File hash changed")
 return b
def probe(job):
 region,f=job
 try:
  b=fetch(f);out=[]
  if f["format"]=="xlsx":
   w=openpyxl.load_workbook(io.BytesIO(b),read_only=True,data_only=True,keep_links=False)
   for s in w.worksheets:
    rows=[]
    for i,r in enumerate(s.iter_rows(max_row=35,max_col=30,values_only=True),1):
     if any(v is not None for v in r):
      rows.append([i,[str(v)[:90] if v is not None else "" for v in r]])
     if len(rows)>=5:break
    out.append({"sheet":s.title,"rows":rows,"dimensions":[s.max_row,s.max_column]})
   w.close()
  else:
   with zipfile.ZipFile(io.BytesIO(b)) as z:
    for m in z.infolist():
     if m.filename.lower().endswith(".csv"):
      if m.file_size>50*1024*1024:raise ValueError("Member size")
      raw=z.read(m);enc="utf-8-sig"
      try:s=raw.decode(enc)
      except UnicodeDecodeError:enc="cp1252";s=raw.decode(enc)
      lines=s.splitlines()[:4]
      out.append({"member":m.filename,"encoding":enc,"first": [x[:450] for x in lines]})
     else:out.append({"member":m.filename})
  return {"region":region,"edition":f["edition"],"result":"read","schema":out}
 except Exception as e:return {"region":region,"edition":f["edition"],"result":"error","error":str(e)[:200]}
if __name__=="__main__":
 jobs=[(t["id"],f) for t in json.loads(P.read_text()) for f in t["files"]]
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as p:result=list(p.map(probe,jobs))
 # Output only a small bounded sample to map columns; source is publicly licensed.
 for r in result:
  if r["region"]=="toscana" and "Arezzo" not in r["edition"]:print(r["region"],r["edition"],r["result"],flush=True)
  else:print(json.dumps(r,ensure_ascii=False),flush=True)
