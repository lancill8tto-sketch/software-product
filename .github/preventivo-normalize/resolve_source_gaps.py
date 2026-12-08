"""Resolve only outstanding Umbria differences and official Basilicata XML.
No publication, no automatic approval, no credentials."""
import collections, hashlib, io, json, pathlib, re, sys, urllib.parse, urllib.request, zipfile
from html.parser import HTMLParser
from datetime import datetime, timezone
from defusedxml.ElementTree import iterparse
from rights_evidence import api, get, UMBRIA, DATASETS
from probe import fetch
from normalize import umbria
ROOT=pathlib.Path(__file__).parent
PINS=json.loads((ROOT/"pinned.json").read_text())
OUT=pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True,exist_ok=True)
def digest(b):return hashlib.sha256(b).hexdigest()
def compare_umbria():
 t=next(t for t in PINS if t["id"]=="umbria")
 newrows=[];oldrows=[];newstats=collections.Counter();oldstats=collections.Counter();files=[]
 for i,(rid,pin) in enumerate(zip(UMBRIA,t["files"])):
  r,mhash=api("umbria","resource_show",rid)
  if r.get("id")!=rid or r.get("package_id")!=DATASETS["umbria"] or not r.get("name","").startswith("NEW"):raise ValueError("Unexpected licensed resource")
  if "CCBY40" not in str(r.get("license_type","")).upper():raise ValueError("Resource license not confirmed")
  raw,url=get(r["url"],64*1024*1024)
  old=fetch(pin)
  h=digest(raw);files.append({"resource_id":rid,"url":url,"sha256":h,"old_sha256":pin["sha256"],"metadata_sha256":mhash,"bytes":len(raw),"name":r["name"]})
  newrows.extend(umbria(raw,i,newstats));oldrows.extend(umbria(old,i,oldstats))
 def index(rows):
  g=collections.defaultdict(list)
  for r in rows:g[r["code"]].append((r["description"],r["unit"],r["price_micros"]))
  return {k:sorted(v) for k,v in g.items()}
 a,b=index(oldrows),index(newrows)
 both=a.keys()&b.keys()
 changed=[k for k in both if a[k]!=b[k]]
 return {"files":files,"old_stats":dict(oldstats),"new_stats":dict(newstats),"old_codes":len(a),"new_codes":len(b),"added":len(b.keys()-a.keys()),"removed":len(a.keys()-b.keys()),"changed":len(changed),"new_duplicates":sum(len(v)>1 for v in b.values()),"status":"compared","approved":False}
PAGE="https://www.regione.basilicata.it/?temi-im=ufficio-edilizia-pubblica-sociale-e-opere-pubbliche%2Fprezzario-regionale-2026"
def host_ok(url):
 p=urllib.parse.urlsplit(url)
 if p.scheme!="https" or not (p.hostname=="regione.basilicata.it" or (p.hostname or "").endswith(".regione.basilicata.it")) or p.username or p.password or p.port not in (None,443):raise ValueError("Noninstitutional source")
class Redirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  host_ok(newurl);return super().redirect_request(req,fp,code,msg,headers,newurl)
def download(url,limit):
 host_ok(url)
 with urllib.request.build_opener(Redirect()).open(urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; PREVENTIVO-OK source review)"}),timeout=45) as r:
  host_ok(r.geturl());data=r.read(limit+1)
  if len(data)>limit:raise ValueError("Size limit")
  return data,r.geturl()
class Links(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.links=[];self.href=None;self.buf=[]
 def handle_starttag(self,tag,attrs):
  if tag=="a":self.href=dict(attrs).get("href");self.buf=[]
 def handle_data(self,data):
  if self.href:self.buf.append(data)
 def handle_endtag(self,tag):
  if tag=="a" and self.href:self.links.append((self.href," ".join(self.buf)));self.href=None
def basilicata():
 raw,page=download(PAGE,8*1024*1024);parser=Links();parser.feed(raw.decode("utf-8","replace"))
 matches=[urllib.parse.urljoin(page,h) for h,t in parser.links if "xml" in t.lower() and "494" in t and "prezzario" in t.lower()]
 matches=list(dict.fromkeys(matches))
 if len(matches)!=1:raise ValueError("Exactly one explicit current XML link required; found "+str(len(matches)))
 raw,url=download(matches[0],96*1024*1024)
 result={"source_page":page,"url":url,"sha256":digest(raw),"bytes":len(raw),"approved":False}
 if raw.startswith(b"PK"):
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   members=[m for m in z.infolist() if m.filename.lower().endswith(".xml") and not m.is_dir()]
   if len(members)!=1 or members[0].file_size>96*1024*1024:raise ValueError("XML archive ambiguous or too large")
   raw=z.read(members[0]);result["member"]=members[0].filename
 tags=collections.Counter();attributes=collections.Counter();root=None;license_tags=set()
 for event,e in iterparse(io.BytesIO(raw),events=("start","end"),forbid_dtd=True,forbid_entities=True,forbid_external=True):
  if event=="start":
   tag=e.tag.rsplit("}",1)[-1]
   if root is None:root=tag
   tags[tag]+=1
   attributes.update(tag+"@"+k.rsplit("}",1)[-1] for k in e.attrib)
   if re.search(r"licen[cs]|copyright|rights|diritt|licenza",tag,re.I):license_tags.add(tag)
  else:e.clear()
 result.update(status="xml_inspected",xml_sha256=digest(raw),root=root,tag_counts=tags.most_common(50),attribute_counts=attributes.most_common(40),license_tags=sorted(license_tags))
 return result
report={"checked_at":datetime.now(timezone.utc).isoformat(),"approved":False}
for name,fn in [("umbria",compare_umbria),("basilicata",basilicata)]:
 try:report[name]=fn()
 except Exception as e:report[name]={"status":"unresolved","error":type(e).__name__+": "+str(e)[:250],"approved":False}
 print(name,json.dumps(report[name],ensure_ascii=False),flush=True)
(OUT/"review.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
if any(report[n]["status"]=="unresolved" for n in ("umbria","basilicata")):sys.exit(2)
