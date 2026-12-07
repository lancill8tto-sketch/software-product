"""Acquire candidate files; never publish a production catalog or mark prices approved."""
import argparse, concurrent.futures, datetime as dt, hashlib, io, json, pathlib, re, urllib.parse as u, urllib.request as req, zipfile, html.parser, time
ROOT=pathlib.Path(__file__).resolve().parents[1]
MAX=90*1024*1024
class HTTPS(req.HTTPRedirectHandler):
 def redirect_request(self,r,fp,code,msg,headers,new):
  if u.urlsplit(new).scheme!="https":raise ValueError("Non HTTPS redirect")
  return super().redirect_request(r,fp,code,msg,headers,new)
OP=req.build_opener(HTTPS())
def fetch(url,limit=MAX):
 p=u.urlsplit(url)
 if p.scheme!="https" or p.username or p.password:raise ValueError("Invalid source URL")
 safe=u.urlunsplit((p.scheme,p.netloc,u.quote(u.unquote(p.path),safe="/:@!$&'()*+,;=-._~"),p.query,""))
 with OP.open(req.Request(safe,headers={"User-Agent":"MYTICS-PreventivoOK-catalog-acquisition/1.0"}),timeout=30) as r:
  data=r.read(limit+1)
  if not data or len(data)>limit:raise ValueError("Empty or size limit")
  return data,r.geturl(),r.headers.get("Content-Type","")
def inspect(data,fmt):
 if fmt=="pdf":
  if not data.startswith(b"%PDF-"):raise ValueError("Invalid PDF signature")
  return {"format":"pdf"}
 if fmt=="xls":
  if not data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):raise ValueError("Invalid XLS")
  return {"format":"xls"}
 if fmt in ("xlsx","zip"):
  with zipfile.ZipFile(io.BytesIO(data)) as z:
   members=z.infolist()
   if not members or len(members)>5000 or sum(x.file_size for x in members)>600*1024*1024:raise ValueError("ZIP bounds")
   if any(x.flag_bits&1 for x in members):raise ValueError("Encrypted archive")
   if fmt=="xlsx" and "xl/workbook.xml" not in z.namelist():raise ValueError("Not XLSX")
   return {"format":fmt,"members":[{"name":x.filename,"bytes":x.file_size} for x in members[:100]],"member_count":len(members)}
 raise ValueError("Unsupported format")
class Links(html.parser.HTMLParser):
 def __init__(self,url):super().__init__();self.url=url;self.links=[];self.href=None;self.txt=[]
 def handle_starttag(self,t,a):
  if t=="a":self.href=dict(a).get("href");self.txt=[]
 def handle_data(self,s):
  if self.href:self.txt.append(s)
 def handle_endtag(self,t):
  if t=="a" and self.href:
   url=u.urljoin(self.url,self.href);label=" ".join(" ".join(self.txt).split())
   if u.urlsplit(url).scheme=="https" and re.search(r"prezz|elenco|2026|allegato|xlsx|\.xls|\.zip|\.csv|download|scarica",label+" "+url,re.I):self.links.append({"url":url,"label":label[:300]})
   self.href=None
def direct(item,folder,n):
 data,final,typ=fetch(item["url"]);info=inspect(data,item["format"])
 name=f"{n:02d}.{item['format']}";(folder/name).write_bytes(data)
 return {**item,"status":"acquired_candidate","final_url":final,"content_type":typ,"sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"file":str(folder.name+"/"+name),"inspection":info}
def run(t,base):
 folder=base/t["id"];folder.mkdir(parents=True,exist_ok=True)
 row={**t,"approval":"not_approved","results":[],"discovered":[]}
 if t["strategy"]=="previously_acquired":
  row["status"]="previously_acquired_candidate";row["prior_run"]=47858647190;row["prior_sha256"]="f9e7595f3148767378b55da6b50ab0b16edf2dea7655e398ccc2507112b05f9c";return row
 files=t["files"]
 if t["strategy"]=="tuscany_ckan":
  try:
   raw,final,_=fetch("https://dati.toscana.it/api/3/action/package_show?id=prezzario-lavori-2026",4*1024*1024)
   ds=json.loads(raw)["result"];row["dataset_license"]=ds.get("license_title")
   # One CSV ZIP per province; all distinct provincial files must be kept.
   files=[{"url":r["url"],"format":"zip","edition":r.get("name","2026")} for r in ds["resources"] if "csv" in (r.get("format","")+" "+r.get("name","")+" "+r.get("url","")).lower() and ".zip" in r.get("url","").lower() and u.urlsplit(r["url"]).hostname in ("dati.toscana.it","www.dati.toscana.it")]
   row["expected_provincial_files"]=10
   if len(files)!=10:row["scope_warning"]="Expected ten provincial archives; inspect resource selection"
  except Exception as e:row["discovery_error"]=str(e)[:300]
 for n,item in enumerate(files,1):
  try:row["results"].append(direct(item,folder,n))
  except Exception as e:row["results"].append({**item,"status":"download_failed","error":str(e)[:300]})
 if t["strategy"]=="discover_only":
  try:
   raw,final,_=fetch(t["source"],4*1024*1024);p=Links(final);p.feed(raw.decode("utf-8",errors="replace"));row["discovered"]=p.links[:100]
  except Exception as e:row["discovery_error"]=str(e)[:300]
 ok=sum(r["status"]=="acquired_candidate" for r in row["results"])
 row["status"]="acquired_candidate" if ok and ok==len(files) and not row.get("scope_warning") else "partial_candidate" if ok else "needs_download"
 return row
def main():
 p=argparse.ArgumentParser();p.add_argument("--out",type=pathlib.Path,required=True);a=p.parse_args()
 cfg=json.loads((ROOT/"data/acquisition-plan.json").read_text());a.out.mkdir(parents=True,exist_ok=True)
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(lambda t:run(t,a.out/"raw"),cfg["territories"]))
 report={"schema":1,"checked_at":dt.datetime.now(dt.timezone.utc).isoformat(),"territories":rows,"approved":0}
 (a.out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
 for r in rows:print(r["id"],r["status"],"files",sum(x["status"]=="acquired_candidate" for x in r["results"]),"discovered",len(r["discovered"]),";",r.get("discovery_error",""),";",";".join(x.get("error","") for x in r["results"]))
 print("TERRITORIES_ACQUIRED_OR_PREVIOUS",sum(r["status"] in ("acquired_candidate","previously_acquired_candidate") for r in rows),"/21; approved 0/21")
if __name__=="__main__":main()
