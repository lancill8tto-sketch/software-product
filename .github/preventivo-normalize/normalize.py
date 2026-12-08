"""Reproducible candidate normalization. Never activates a catalog or publishes data."""
import csv, io, json, zipfile, hashlib, re, pathlib, sys, collections, unicodedata, concurrent.futures
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
import openpyxl
from probe import fetch, P
OUT=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/po-candidates")
OUT.mkdir(parents=True,exist_ok=True)
PROVINCES={"Arezzo":"arezzo","Firenze":"firenze","Grosseto":"grosseto","Livorno":"livorno","Lucca":"lucca","Massa Carrara":"massa-carrara","Pisa":"pisa","Pistoia":"pistoia","Prato":"prato","Siena":"siena"}
LICENSES={"puglia":"https://dati.puglia.it/v2/dataset/prezzario-regione-puglia-2026","toscana":"https://www.dati.gov.it/node/view-dataset/dataset?id=d22385b3-c5b9-49c4-8fd1-765997eeb25f","umbria":"https://www.dati.gov.it/node/view-dataset/dataset?id=fd539832-5c57-41e4-973e-74f69451a818"}
def clean(v):
 if v is None:return ""
 if isinstance(v,float):return format(Decimal(str(v)),"f")
 return re.sub(r"\s+"," ",str(v)).strip()
def micros(v):
 s=clean(v)
 if not re.fullmatch(r"\d{1,10}([.,]\d{1,12})?",s):raise ValueError("Invalid price")
 d=Decimal(s.replace(",","."))
 m=d*1000000
 if m!=m.to_integral_value():raise ValueError("More than six decimal places")
 if m<=0 or m>9007199254740991:raise ValueError("Nonpositive/oversized price")
 return int(m)
def row(code,desc,unit,value,source,sheet,n):
 m=micros(value)
 if not code or len(code)>128 or not desc or not unit or len(unit)>80 or len(desc)>25000:raise ValueError("Missing or oversized field")
 if unit.casefold() in {"null","none","-","n.d."} or "%" in unit:raise ValueError("Non-comparable unit")
 return {"code":code,"description":desc,"unit":unit,"price_cents":(m+5000)//10000,"price_micros":m,"source_index":source,"source_sheet":sheet,"source_row":n}
def combine(*parts):return " — ".join(dict.fromkeys(x for x in map(clean,parts) if x))
def sheets(raw):
 w=openpyxl.load_workbook(io.BytesIO(raw),read_only=True,data_only=True,keep_links=False)
 try:
  for s in w.worksheets:yield s.title,s.iter_rows(values_only=True)
 finally:w.close()
def puglia(raw,idx,stats):
 for sheet,rows in sheets(raw):
  header=[clean(x) for x in next(rows)]
  expected=["codice_pug2026","voce","articolo","um","TOTALE_GENERALE"]
  if sheet!="lavorazioni" or any(header.count(x)!=1 for x in expected):raise ValueError("Puglia schema changed")
  ids=[header.index(x) for x in expected]
  for n,r in enumerate(rows,2):
   if not any(x is not None for x in r):continue
   stats["source_rows"]+=1
   try:
    code,voce,articolo,unit,value=[r[i] for i in ids]
    yield row(clean(code),combine(voce,articolo),clean(unit),value,idx,sheet,n)
   except (ValueError,InvalidOperation,IndexError) as e:stats["excluded_invalid"]+=1;stats["reason_"+str(e)[:80]]+=1
def toscana(raw,idx,province,stats):
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  members=[m for m in z.infolist() if re.search(r"-Articolo-2026\.csv$",m.filename,re.I)]
  if len(members)!=1 or members[0].file_size>80*1024*1024:raise ValueError("Toscana article file missing")
  m=members[0]
  with z.open(m) as fp:
   with io.TextIOWrapper(fp,encoding="utf-8-sig",newline="") as stream:
    reader=csv.reader(stream,delimiter="|",strict=True);header=next(reader)
    expected=["Codice","Tipologia / Famiglia","Capitolo","Voce","Articolo","Unità di misura","Prezzo"]
    if any(header.count(x)!=1 for x in expected):raise ValueError("Toscana schema changed")
    ids=[header.index(x) for x in expected]
    while True:
     n=reader.line_num+1
     try:r=next(reader)
     except StopIteration:break
     if not any(clean(x) for x in r):continue
     stats["source_rows"]+=1
     try:
      code,typ,cap,voce,art,unit,value=[r[i] for i in ids]
      # Distinct provinces; never combine prices from different provinces.
      yield row(clean(code),combine(typ,cap,voce,art),clean(unit),value,idx,m.filename,n)
     except (ValueError,InvalidOperation,IndexError) as e:stats["excluded_invalid"]+=1;stats["reason_"+str(e)[:80]]+=1
def umbria(raw,idx,stats):
 for sheet,rows in sheets(raw):
  h=[clean(x).casefold() for x in next(rows)]
  if not re.fullmatch(r"Capitolo (?:S)?\d+",sheet) or h[:4]!=["numero d'ordine","descrizione dell'articolo","u.m.","prezzo €"]:raise ValueError("Umbria schema changed: "+sheet)
  parents={}
  for n,r in enumerate(rows,2):
   if not any(x is not None for x in r):continue
   stats["source_rows"]+=1
   code,desc,unit,value=map(clean,r[:4])
   if not code or not desc:stats["excluded_invalid"]+=1;continue
   # Only explicit code hierarchy; sibling .0 is the conventional heading for subdivisions.
   parts=code.split(".");suffix=""
   if parts[-1].upper()=="CAM":suffix=".CAM";parts=parts[:-1]
   keys=[".".join(parts[:k])+suffix for k in range(1,len(parts))]
   if suffix:keys += [".".join(parts[:k]) for k in range(1,len(parts))]
   if len(parts)>=3 and parts[-1]!="0":keys.append(".".join(parts[:-1]+["0"])+suffix)
   contexts=[parents[k] for k in keys if k in parents]
   parents[code]=desc
   if not unit or unit.lower()=="null" or value in ("","0","0.0"):
    stats["excluded_headings_or_zero"]+=1;continue
   try:yield row(code,combine(*contexts,desc),unit,value,idx,sheet,n)
   except (ValueError,InvalidOperation) as e:stats["excluded_invalid"]+=1;stats["reason_"+str(e)[:80]]+=1
def output(t,cid,label,files,rows,stats):
 grouped=collections.defaultdict(list)
 for r in rows:grouped[r["code"]].append(r)
 duplicates={k:v for k,v in grouped.items() if len(v)>1}
 accepted=[v[0] for k,v in grouped.items() if len(v)==1]
 stats["duplicate_codes"]=len(duplicates);stats["excluded_duplicate_rows"]=sum(map(len,duplicates.values()))
 stats["normalized_rows"]=len(accepted);stats["high_precision_rows"]=sum(r["price_micros"]%10000!=0 for r in accepted)
 if not accepted:raise ValueError("Empty catalog")
 sources=[{"url":f["url"],"sha256":f["sha256"]} for f in files]
 # Single file retains original hash; multi-file identity commits to exact ordered sources.
 digest=sources[0]["sha256"] if len(sources)==1 else hashlib.sha256(json.dumps(sources,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
 edition="2025" if t["id"]=="umbria" else "2026"
 c={"schema":1,"id":cid,"region":label,"region_id":t["id"],"edition":edition,"source_kind":"official","approval":"candidate","source_sha256":digest,"sources":sources,"source_page":sources[0]["url"],"official_page":t["official_page"],"reuse_approved":False,"technical_review":False,"scope_review":False,"monitor_current":False,"license_evidence":LICENSES[t["id"]],"rows":accepted}
 path=OUT/(cid+".json");path.write_text(json.dumps(c,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
 return {"id":cid,"region":label,"sources":len(sources),**stats,"candidate_sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"bytes":path.stat().st_size,"approved":False}
def process(t):
 files=t["files"];summary=[]
 if t["id"]=="toscana":
  if len(files)!=10:raise ValueError("Ten provinces required")
  seen=set()
  for f in files:
   name=f["edition"].removeprefix("2026 ").split(". (CSV)")[0]
   slug=PROVINCES[name]
   if slug in seen:raise ValueError("Duplicate province")
   seen.add(slug);stats=collections.Counter()
   rows=list(toscana(fetch(f),0,name,stats));summary.append(output(t,"toscana-"+slug,"Toscana — "+name,[f],rows,stats))
  if len(seen)!=10:raise ValueError("Missing province")
 else:
  stats=collections.Counter();rows=[]
  if len(files)!=(1 if t["id"]=="puglia" else 3):raise ValueError("Unexpected source count")
  for i,f in enumerate(files):rows.extend((puglia if t["id"]=="puglia" else umbria)(fetch(f),i,stats))
  summary.append(output(t,t["id"],t["name"],files,rows,stats))
 return summary
if __name__=="__main__":
 data=json.loads(P.read_text())
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:out=[r for group in pool.map(process,data) for r in group]
 (OUT/"summary.json").write_text(json.dumps(out,ensure_ascii=False,indent=2))
 for r in out:print(json.dumps(r,ensure_ascii=False),flush=True)
 if len(out)!=12:raise ValueError("12 catalog candidates expected")
