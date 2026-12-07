"""Sicily official XLS candidate: preserves hierarchy and records every excluded row.
Never marks data verified. No personal data; output is an administrative artifact.
"""
import argparse, hashlib, json, pathlib, re
from collections import Counter
from decimal import Decimal
import xlrd
ROOT=pathlib.Path(__file__).resolve().parents[1]
HEADER=["Codice","Descrizione","Un.Mis.","1° Prezzo Unit.","Prez.Applic.","Imp.Manod.","%Manodopera"]
def parse(raw,meta):
 digest=hashlib.sha256(raw).hexdigest()
 if digest!=meta["source_sha256"]:raise ValueError("Fonte modificata: nuova revisione obbligatoria")
 book=xlrd.open_workbook(file_contents=raw)
 s=book.sheet_by_name(meta["source_sheet"])
 if s.nrows!=meta["source_sheet_rows"] or s.ncols!=len(HEADER) or s.row_values(1)!=HEADER:raise ValueError("Struttura cambiata")
 rows=[];excluded=[];parents={};seen=set();counts=Counter();resource_rows=[];raw_anomalies=[]
 def skip(i,reason,code):
  counts[reason]+=1;excluded.append(dict(source_row=i+1,code=str(code),reason=reason))
 for i in range(2,s.nrows):
  cells=[s.cell(i,j) for j in range(7)];code,description,unit,first,applied,labour,labour_pct=[c.value for c in cells]
  if all(c.value=="" for c in cells):skip(i,"empty",code);continue
  if any(c.ctype==xlrd.XL_CELL_ERROR for c in cells):skip(i,"cell_error",code);continue
  if not isinstance(code,str) or not re.fullmatch(r"SIC24_\d+(?:\.\d+)*",code.strip()):
   # Preserve all original columns. Resource tariffs are NOT work-item prices.
   item=dict(source_row=i+1,source_sheet=s.name,values=[c.value for c in cells],cell_types=[c.ctype for c in cells])
   if i+1>=7673:
    resource_rows.append(item);skip(i,"resource_section_preserved",code)
   else:
    raw_anomalies.append(item);skip(i,"unexpected_work_code",code)
   continue
  code=code.strip()
  if not isinstance(description,str) or not description.strip():skip(i,"missing_description",code);continue
  if code in seen:raw_anomalies.append(dict(source_row=i+1,source_sheet=s.name,values=[c.value for c in cells]));skip(i,"duplicate_code",code);continue
  seen.add(code);description=description.strip()
  if unit=="" and first=="" and applied=="":parents[code]=(description,i+1);skip(i,"heading_or_parent",code);continue
  if not isinstance(unit,str) or not unit.strip() or cells[4].ctype!=xlrd.XL_CELL_NUMBER:raw_anomalies.append(dict(source_row=i+1,source_sheet=s.name,values=[c.value for c in cells]));skip(i,"missing_unit_or_applicable_price",code);continue
  price=Decimal(str(applied));cents=price*100
  if not price.is_finite() or price<0 or cents!=cents.to_integral_value() or cents>9007199254740991:raw_anomalies.append(dict(source_row=i+1,source_sheet=s.name,values=[c.value for c in cells]));skip(i,"invalid_or_subcent_price",code);continue
  # Context is inherited only from exact dotted prefixes; keep separate from the original text.
  parts=code.split(".");context=[]
  for j in range(1,len(parts)):
   p=".".join(parts[:j])
   if p in parents:
    desc,row=parents[p];context.append(dict(code=p,description=desc,source_row=row))
  rows.append(dict(code=code,description=description,unit=unit.strip(),price_cents=int(cents),source_sheet=s.name,source_row=i+1,parent_context=context,source_price_column="Prez.Applic.",source_price=str(price),first_unit_price=str(first),labour_amount=str(labour),labour_percent=str(labour_pct)))
  counts["priced"]+=1
 if len(rows)+len(excluded)!=s.nrows-2 or not rows:raise ValueError("Contabilità righe non valida")
 result=dict(meta,approval="candidate_pending_corrections_and_reuse_review",reviewed_at=None,rows=rows)
 summary=dict(source_sha256=digest,sheet=s.name,source_rows=s.nrows,header_rows=2,counts=dict(counts),excluded=excluded,auxiliary_sheets=[dict(name=x.name,rows=x.nrows,columns=x.ncols) for x in book.sheets() if x.name!=s.name],resource_rows=resource_rows,raw_anomalies=raw_anomalies)
 return result,summary
def main():
 p=argparse.ArgumentParser();p.add_argument("xls",type=pathlib.Path);p.add_argument("output",type=pathlib.Path);a=p.parse_args()
 a.output.mkdir(parents=True,exist_ok=True)
 result,summary=parse(a.xls.read_bytes(),json.loads((ROOT/"data/sicilia.json").read_text(encoding="utf-8")))
 for name,obj in [("candidate-sicilia.json",result),("audit-sicilia.json",summary)]:
  with (a.output/name).open("x",encoding="utf-8") as f:json.dump(obj,f,ensure_ascii=False,separators=(",",":"))
 print("SOURCE_ROWS",summary["source_rows"],"COUNTS",json.dumps(summary["counts"],sort_keys=True))
 print("AUXILIARY_SHEETS",summary["auxiliary_sheets"])
 print("RESOURCES_PRESERVED",len(summary["resource_rows"]),"ANOMALIES_PRESERVED",len(summary["raw_anomalies"]))
 for x in summary["raw_anomalies"]:print("ANOMALY",x["source_row"],repr(x["values"])[:300])
 for reason in sorted(summary["counts"]):
  if reason not in ("priced","heading_or_parent"):
   print("EXCLUSION_SAMPLE",reason, [x for x in summary["excluded"] if x["reason"]==reason][:20])
 print("Candidate only. Verify official corrections, licensing/reuse and atypical rows before approval.")
if __name__=="__main__":main()
