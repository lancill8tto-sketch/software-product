"""Weekly candidate retrieval and public metadata only. Never promote unreviewed content."""
import concurrent.futures,datetime as dt,hashlib,html.parser,io,json,pathlib,re,ssl,urllib.parse as u,urllib.request as req,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
PLAN=pathlib.Path(__file__).with_name("plan.json")
STATE=ROOT/"preventivo-ok/catalog-status.json"
MAX=90*1024*1024
class HTTPS(req.HTTPRedirectHandler):
 def redirect_request(self,r,fp,code,msg,headers,new):
  if u.urlsplit(new).scheme!="https":raise ValueError("Non HTTPS redirect")
  return super().redirect_request(r,fp,code,msg,headers,new)
def fetch(url,limit=MAX):
 p=u.urlsplit(url)
 if p.scheme!="https" or p.username or p.password:raise ValueError("Invalid source URL")
 safe=u.urlunsplit((p.scheme,p.netloc,u.quote(u.unquote(p.path),safe="/:@!$&'()*+,;=-._~"),p.query,""))
 op=req.build_opener(HTTPS())
 with op.open(req.Request(safe,headers={"User-Agent":"MYTICS-PreventivoOK-catalog-refresh/1.0"}),timeout=25) as r:
  data=r.read(limit+1)
  if not data or len(data)>limit:raise ValueError("Empty or size limit")
  return data,r.geturl()
def inspect(data,fmt):
 if fmt=="auto":
  if data.startswith(b"%PDF-"):fmt="pdf"
  elif data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):fmt="xls"
  elif data.startswith(b"PK"):
   with zipfile.ZipFile(io.BytesIO(data)) as z:
    fmt="xlsx" if "xl/workbook.xml" in z.namelist() else "ods" if "mimetype" in z.namelist() and "content.xml" in z.namelist() else "zip"
  elif data.lstrip().startswith(b"<?xml"):fmt="xml"
  else:raise ValueError("Unrecognized format")
 if fmt=="pdf" and data.startswith(b"%PDF-"):return fmt
 if fmt=="xls" and data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):return fmt
 if fmt=="xml" and data.lstrip().startswith(b"<?xml") and not re.search(br"<!DOCTYPE|<!ENTITY",data,re.I):return fmt
 if fmt in ("xlsx","ods","zip"):
  if not zipfile.is_zipfile(io.BytesIO(data)):raise ValueError("Invalid archive signature")
  with zipfile.ZipFile(io.BytesIO(data)) as z:
   m=z.infolist()
   if not m or len(m)>5000 or sum(x.file_size for x in m)>600*1024*1024 or any(x.flag_bits&1 for x in m):raise ValueError("Archive bounds")
   if fmt=="xlsx" and "xl/workbook.xml" not in z.namelist():raise ValueError("Not XLSX")
   if fmt=="ods" and ("mimetype" not in z.namelist() or z.getinfo("mimetype").file_size>100 or z.read("mimetype")!=b"application/vnd.oasis.opendocument.spreadsheet" or "content.xml" not in z.namelist()):raise ValueError("Not ODS")
   return fmt
 raise ValueError("Invalid file signature")
class Links(html.parser.HTMLParser):
 def __init__(self,url):super().__init__();self.url=url;self.links=[];self.href=None;self.txt=[]
 def handle_starttag(self,t,a):
  if t=="a":self.href=dict(a).get("href");self.txt=[]
 def handle_data(self,s):
  if self.href:self.txt.append(s)
 def handle_endtag(self,t):
  if t=="a" and self.href:
   url=u.urljoin(self.url,self.href);label=" ".join(" ".join(self.txt).split())
   if u.urlsplit(url).scheme=="https" and re.search(r"prezz|elenco|tariff|listino|rettific|corrig|aggiorn|prorog",label+" "+url,re.I):self.links.append((url,label[:180]))
   self.href=None
def try_file(item,kind):
 row={"kind":kind,"url":item["url"],"edition":item.get("edition","")}
 for _ in range(2):
  try:
   data,final=fetch(item["url"]);fmt=inspect(data,item["format"])
   row.update(result="downloaded",format=fmt,sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),final_url=final)
   if item.get("expected_sha256"):row["matches_prior_hash"]=row["sha256"]==item["expected_sha256"]
   return row
  except Exception as e:row.update(result="failed",error=str(e)[:180])
 return row
def discover(t):
 candidates={};pages=[];year=dt.date.today().year
 allowed={u.urlsplit(x).hostname for x in t["discovery_pages"]}
 for page in t["discovery_pages"][:3]:
  try:
   data,final=fetch(page,6*1024*1024);parser=Links(final);parser.feed(data.decode("utf-8",errors="replace"));pages.append({"url":page,"result":"read","links":len(parser.links)})
   for url,label in parser.links:
    p=u.urlsplit(url);s=label+" "+url
    if p.hostname not in allowed or not re.search(str(year),s) or not re.search(r"prezz|elenco|tariff|listino",s,re.I) or re.search(r"analisi|metodolog|deliber|transcodific",label,re.I):continue
    m=re.search(r"\.(xlsx|xls|ods|xml|zip|pdf)(?:$|/)",p.path,re.I)
    if m:candidates[url]={"url":url,"format":m.group(1).lower(),"edition":label}
  except Exception as e:pages.append({"url":page,"result":"failed","error":str(e)[:180]})
 return list(candidates.values())[:6],pages
def check(t,old,stamp):
 obs=[];primary=list(t["primary"]);pages=[]
 if t["strategy"]=="tuscany_ckan":
  try:
   year=dt.date.today().year
   raw,_=fetch("https://dati.toscana.it/api/3/action/package_show?id=prezzario-lavori-"+str(year),4*1024*1024)
   ds=json.loads(raw)["result"]
   primary=[{"url":r["url"],"format":"zip","edition":r.get("name",str(year))} for r in ds["resources"] if "csv" in (r.get("format","")+" "+r.get("name","")+" "+r.get("url","")).lower() and ".zip" in r.get("url","").lower() and u.urlsplit(r["url"]).hostname in ("dati.toscana.it","www.dati.toscana.it")]
   pages.append({"result":"read","dataset_license":ds.get("license_title"),"provincial_files":len(primary)})
  except Exception as e:pages.append({"result":"failed","error":str(e)[:180]})
 # Discover each week, including when a previously pinned edition is still reachable.
 if t["strategy"]!="tuscany_ckan":
  found,logs=discover(t);pages.extend(logs)
  seen={x["url"] for x in primary};primary.extend(x for x in found if x["url"] not in seen)
 obs.extend(try_file(i,"institutional") for i in primary)
 # Keep trying the alternative if original is missing, never promote it automatically.
 if t["secondary"] and (not primary or not all(o["result"]=="downloaded" for o in obs)):
  obs.extend(try_file(i,"alternative") for i in t["secondary"])
 obs.extend(try_file(i,"act") for i in t["evidence"])
 downloaded=[o for o in obs if o["result"]=="downloaded" and o["kind"]!="act"]
 original=[o for o in downloaded if o["kind"]=="institutional"]
 alternative=[o for o in downloaded if o["kind"]=="alternative"]
 if original:
  acquisition="partial_or_historical" if t["historical"] or t["scope_unverified"] or not primary or len(original)<len(primary) or (t["strategy"]=="tuscany_ckan" and len(original)!=10) else "institutional_candidate"
 elif alternative:acquisition="alternative_candidate"
 else:acquisition=old.get("acquisition","missing")
 r={"id":t["id"],"name":t["name"],"official_page":t["official_page"],"acquisition":acquisition,"structural_review":"pending" if downloaded else old.get("structural_review","pending"),"status":"blocked","reason":"Catalogo non ancora ammesso: verifica di completezza, vigenza e diritti di riutilizzo necessaria.","checked_at":stamp,"last_success":stamp if downloaded else old.get("last_success"),"source_edition":(downloaded[0]["edition"] if downloaded else old.get("source_edition")),"observations":obs,"discovery":pages,"latest_downloads":downloaded if downloaded else old.get("latest_downloads",[])}
 # A separately reviewed, explicitly authorized immutable version is the only future promotion path.
 # Refuse unknown new hashes, failed checks, expired or unreviewed entries. No approvals currently exist.
 approved=t.get("approved")
 if approved and approved.get("reuse_approved") is True and approved.get("technical_review") is True and approved.get("scope_review") is True and approved.get("kind") in ("official","alternative") and approved.get("valid_from","9999")<=stamp[:10]<=approved.get("valid_until","0000"):
  expected=set(approved.get("sha256",[]));actual={o["sha256"] for o in downloaded if o["kind"]==("institutional" if approved["kind"]=="official" else "alternative")}
  if expected and actual==expected and all(o["result"]=="downloaded" for o in obs if o["kind"]==("institutional" if approved["kind"]=="official" else "alternative")) and not (approved["kind"]=="alternative" and original) and approved.get("catalog_imported") is True and approved.get("approval_reference"):
   r.update(status=approved["kind"],reason="Catalogo ammesso per questa versione; presa visione richiesta." if approved["kind"]=="alternative" else "Fonte istituzionale verificata.",source_edition=approved.get("edition"),valid_until=approved["valid_until"])
 print(t["id"],r["acquisition"],"downloads",len(downloaded),"status",r["status"],flush=True)
 return r
def main():
 plan=json.loads(PLAN.read_text());old=json.loads(STATE.read_text());prior={r["id"]:r for r in old["territories"]}
 assert len(plan["territories"])==21 and set(prior)=={r["id"] for r in plan["territories"]}
 stamp=dt.datetime.now(dt.timezone.utc).isoformat()
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(lambda t:check(t,prior[t["id"]],stamp),plan["territories"]))
 # Raw files remain temporary memory only; do not redistribute unreviewed datasets.
 state={"schema":1,"checked_at":stamp,"notice_version":"PO-ALT-2026-12-07-v1","territories":rows}
 STATE.write_text(json.dumps(state,ensure_ascii=False,indent=2)+"\n")
 print("CATALOGS_APPROVED",sum(r["status"] in ("official","alternative") for r in rows),"/21")
if __name__=="__main__":main()
