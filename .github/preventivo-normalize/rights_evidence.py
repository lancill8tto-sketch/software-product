"""Acquire evidence from publisher CKAN metadata; never publish catalogs or approve rights."""
import json, hashlib, urllib.request, urllib.parse, pathlib, sys, concurrent.futures
from datetime import datetime, timezone
ROOT=pathlib.Path(__file__).parent
PINS=json.loads((ROOT/"pinned.json").read_text())
APIS={
 "puglia":"https://dati.puglia.it/ckan/api/3/action/",
 "toscana":"https://dati.toscana.it/api/3/action/",
 "umbria":"https://dati.regione.umbria.it/api/3/action/"
}
DATASETS={"puglia":"ca4dc50e-4761-4e43-b01c-bc9010a19701","toscana":"7d0fd279-fbae-44a8-8f71-6986514acf0c","umbria":"4be64a57-8e89-4d09-b876-7a1ecd5f20e0"}
UMBRIA=["16f0cf31-11c2-41c5-ab37-efee885b6560","153d89ea-71fc-4784-bf52-417bb1eb1a11","7e03f4ca-dd12-40cd-8e3b-7a2627e268c5"]
HOSTS={"dati.puglia.it","dati.toscana.it","www.dati.toscana.it","dati.regione.umbria.it"}
def check_url(url):
 p=urllib.parse.urlsplit(url)
 if p.scheme!="https" or p.hostname not in HOSTS or p.username or p.password or p.port not in (None,443):raise ValueError("Unapproved source host")
class Redirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  check_url(newurl)
  return super().redirect_request(req,fp,code,msg,headers,newurl)
OPENER=urllib.request.build_opener(Redirect())
def get(url,limit):
 check_url(url)
 with OPENER.open(urllib.request.Request(url,headers={"User-Agent":"MYTICS-PREVENTIVO-OK-source-review/1.0","Accept":"*/*"}),timeout=30) as r:
  check_url(r.geturl())
  b=r.read(limit+1)
  if len(b)>limit:raise ValueError("Size limit")
  return b,r.geturl()
def api(region,action,id):
 raw,_=get(APIS[region]+action+"?"+urllib.parse.urlencode({"id":id}),8*1024*1024)
 j=json.loads(raw)
 if j.get("success") is not True:raise ValueError("CKAN failure")
 return j["result"],hashlib.sha256(raw).hexdigest()
def metadata(r):
 return {k:r.get(k) for k in ("id","name","format","url","last_modified","metadata_modified","size","license_type","license_id","license_title")}
def resource(region,rid,pin):
 item={"region":region,"resource_id":rid,"expected_sha256":pin["sha256"],"expected_edition":pin["edition"],"approved":False}
 try:
  r,mhash=api(region,"resource_show",rid)
  if r.get("id")!=rid or r.get("package_id")!=DATASETS[region]:raise ValueError("Unexpected resource identity")
  item["metadata"]=metadata(r);item["metadata_sha256"]=mhash
  raw,url=get(r["url"],64*1024*1024)
  if not raw.startswith(b"PK\x03\x04"):raise ValueError("Not ZIP/XLSX")
  h=hashlib.sha256(raw).hexdigest()
  item.update(bytes=len(raw),actual_sha256=h,final_url=url,match=h==pin["sha256"],status="matched" if h==pin["sha256"] else "changed_review")
 except Exception as e:item.update(status="unverified",error=type(e).__name__+": "+str(e)[:200])
 return item
def dataset(region):
 try:
  d,h=api(region,"package_show",DATASETS[region])
  if d.get("id")!=DATASETS[region]:raise ValueError("Dataset mismatch")
  return {"region":region,"metadata_sha256":h,"license_id":d.get("license_id"),"license_title":d.get("license_title"),"license_url":d.get("license_url"),"resources":[metadata(r) for r in d.get("resources",[])],"status":"read"}
 except Exception as e:return {"region":region,"status":"unverified","error":type(e).__name__+": "+str(e)[:200]}
def main():
 jobs=[]
 for t in PINS:
  for i,f in enumerate(t["files"]):
   rid=UMBRIA[i] if t["id"]=="umbria" else f["url"].split("/resource/")[1].split("/")[0]
   jobs.append((t["id"],rid,f))
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  datasets=list(pool.map(dataset,APIS))
  results=list(pool.map(lambda j:resource(*j),jobs))
 report={"checked_at":datetime.now(timezone.utc).isoformat(),"purpose":"source evidence only","approved":False,"datasets":datasets,"resources":results,"counts":{s:sum(r["status"]==s for r in results) for s in ("matched","changed_review","unverified")}}
 pathlib.Path(sys.argv[1]).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
 print(json.dumps(report["counts"]),flush=True)
 for r in results:print(r["region"],r["resource_id"],r["status"],flush=True)
 # Network errors and mismatches are reported, not silently interpreted as approval.
 if any(r["status"]!="matched" for r in results) or any(d["status"]!="read" for d in datasets):sys.exit(2)
if __name__=="__main__":main()
