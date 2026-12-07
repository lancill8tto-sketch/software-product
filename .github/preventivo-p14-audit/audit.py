import collections,concurrent.futures,datetime,hashlib,importlib.util,io,json,pathlib,re,sys,xml.etree.ElementTree as ET,zipfile
from openpyxl import load_workbook
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("acquire",ROOT/"preventivo-ok/laboratorio/tools/acquire_national.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
cfg=json.loads(pathlib.Path(__file__).with_name("plan.json").read_text())
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
T="{urn:oasis:names:tc:opendocument:xmlns:table:1.0}"
O="{urn:oasis:names:tc:opendocument:xmlns:office:1.0}"
P="{urn:oasis:names:tc:opendocument:xmlns:text:1.0}"
def read_xml(z,name):
 info=z.getinfo(name)
 if info.file_size>100*1024*1024:raise ValueError("XML exceeds limit")
 data=z.read(name)
 if re.search(br"<!DOCTYPE|<!ENTITY",data,re.I):raise ValueError("DTD or entity forbidden")
 return ET.fromstring(data)
def scan_ods(z,codes):
 if z.read("mimetype")!=b"application/vnd.oasis.opendocument.spreadsheet":raise ValueError("not ODS")
 root=read_xml(z,"content.xml");sheet_stats=[];present=set()
 for tab in root.findall(".//"+O+"spreadsheet/"+T+"table"):
  stats=collections.Counter();found=set();name=tab.get(T+"name","")
  for row in tab.iter(T+"table-row"):
   rep=int(row.get(T+"number-rows-repeated","1"))
   if rep<1 or rep>1100000:raise ValueError("bad row repeat")
   cells=[c for c in row if c.tag==T+"table-cell"]
   texts=[];nums=0
   for c in cells:
    txt=" ".join("".join(p.itertext()) for p in c.iter(P+"p")).strip()
    if txt:texts.append(txt)
    if c.get(O+"value-type") in ("float","currency","percentage"):nums+=1
    if c.get(T+"formula"):stats["formula_cells"]+=1
   if not texts and not nums:continue
   stats["nonempty_xml_rows"]+=1;stats["nonempty_represented_rows"]+=rep
   if texts and nums:stats["rows_with_text_and_number"]+=1
   for txt in texts:
    for code in codes:
     if txt==code or txt.startswith(code+"."):found.add(code)
   if texts and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]{3,70}",texts[0]) and nums:stats["possible_code_numeric_rows"]+=1
  sheet_stats.append({"sheet":name,**stats});present|=found
 return {"sheets":sheet_stats,"macro_members":sum(n.startswith(("Basic/","Scripts/")) for n in z.namelist()),"official_corrected_code_presence":sorted(present),"official_corrected_code_missing":sorted(set(codes)-present)}
def scan_xml_bundle(z):
 reports=[]
 for n in z.namelist():
  if not n.lower().endswith(".xml"):continue
  root=read_xml(z,n);tags=collections.Counter(e.tag.rsplit("}",1)[-1] for e in root.iter());attrs=collections.Counter(k.rsplit("}",1)[-1] for e in root.iter() for k in e.attrib)
  reports.append({"member":n,"root":root.tag.rsplit("}",1)[-1],"element_count":sum(tags.values()),"frequent_tags":tags.most_common(20),"frequent_attributes":attrs.most_common(15)})
 if len(reports)!=3:raise ValueError("Expected three XML volumes")
 return {"volumes":reports}
def scan_xlsx(data,z):
 for n in z.namelist():
  if n.lower().endswith(".xml") and z.getinfo(n).file_size<100*1024*1024:
   if re.search(br"<!DOCTYPE|<!ENTITY",z.read(n),re.I):raise ValueError("Unsafe XML")
 wb=load_workbook(io.BytesIO(data),read_only=True,data_only=False,keep_links=False);stats=[]
 try:
  for sh in wb:
   if (sh.max_row or 0)>200000 or (sh.max_column or 0)>100:raise ValueError("Worksheet limits")
   rows=nums=formulas=0;headers=[]
   for row in sh.iter_rows():
    vals=[c.value for c in row if c.value is not None]
    if not vals:continue
    rows+=1
    if rows<=4:headers.append([str(v)[:90] for v in vals[:15]])
    if any(isinstance(v,(float,int)) and not isinstance(v,bool) for v in vals):nums+=1
    formulas+=sum(c.data_type=="f" for c in row)
   stats.append({"sheet":sh.title,"nonempty_rows":rows,"rows_with_number":nums,"formula_cells":formulas,"first_rows_for_schema_review":headers})
 finally:wb.close()
 return {"sheets":stats,"macro_members":sum("vbaproject" in n.lower() for n in z.namelist())}
def run(t):
 r={"id":t["id"],"expected_sha256":t["sha"],"official":t["official"],"act":t["act"],"license":"unverified","official_equivalence":"unverified","approved":False}
 try:
  data,final,typ=a.fetch(t["url"]);actual=hashlib.sha256(data).hexdigest();r.update(actual_sha256=actual,bytes=len(data),final_url=final,hash_match=actual==t["sha"] and len(data)==t["bytes"])
  if not r["hash_match"]:raise ValueError("Copy changed since acquisition; quarantine")
  with zipfile.ZipFile(io.BytesIO(data)) as z:
   if len(z.infolist())>5000 or sum(i.file_size for i in z.infolist())>600*1024*1024 or any(i.flag_bits&1 for i in z.infolist()):raise ValueError("Archive bounds")
   if t["format"]=="ods":r["inspection"]=scan_ods(z,t.get("codes",[]))
   elif t["format"]=="zip":r["inspection"]=scan_xml_bundle(z)
   else:r["inspection"]=scan_xlsx(data,z)
  r["status"]="structural_audit_pass_not_official_comparison"
 except Exception as e:r.update(status="audit_failed",error=str(e)[:250])
 return r
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:rows=list(pool.map(run,cfg["files"]))
report={"schema":1,"checked_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"territories":rows,"approved":0}
(out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
for r in rows:
 print(r["id"],r["status"],"hash_match",r.get("hash_match"),"error",r.get("error",""))
 print("INSPECTION",json.dumps(r.get("inspection",{}),ensure_ascii=False))
print("STRUCTURE_PASS",sum(r["status"]=="structural_audit_pass_not_official_comparison" for r in rows),"/6; FULL_OFFICIAL_EQUIVALENCE 0/6; APPROVED 0/21")
if any(r["status"]=="audit_failed" for r in rows):sys.exit(1)
