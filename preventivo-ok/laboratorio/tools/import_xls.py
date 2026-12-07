"""Create candidate only; never approve an official dataset automatically."""
import argparse,hashlib,json,pathlib
from decimal import Decimal
import xlrd
ROOT=pathlib.Path(__file__).resolve().parents[1]
def main():
 p=argparse.ArgumentParser()
 p.add_argument("file",type=pathlib.Path);p.add_argument("--inspect",action="store_true");p.add_argument("--sheet");p.add_argument("--output",type=pathlib.Path)
 for name in ["start","end","code","description","unit","price"]:p.add_argument("--"+name,type=int)
 a=p.parse_args()
 raw=a.file.read_bytes()
 if len(raw)>100*1024*1024:raise ValueError("File troppo grande")
 book=xlrd.open_workbook(file_contents=raw)
 if a.inspect:
  for s in book.sheets():
   print(s.name,s.nrows,s.ncols)
   for i in range(min(s.nrows,15)):print(i+1,repr(s.row_values(i)))
  return
 if not a.sheet or not a.output or not a.output.name.startswith("candidate-") or a.output.suffix!=".json" or any(v is None or v<1 for v in [a.start,a.end,a.code,a.description,a.unit,a.price]):p.error("Mappatura esplicita, indici da 1 e candidate-*.json obbligatori")
 s=book.sheet_by_name(a.sheet);idx=[v-1 for v in [a.code,a.description,a.unit,a.price]]
 if len(set(idx))!=4 or max(idx)>=s.ncols or a.end>s.nrows or a.start>a.end:raise ValueError("Mappatura non valida")
 rows=[];seen=set()
 for i in range(a.start-1,a.end):
  cells=[s.cell(i,j) for j in idx];vals=[c.value for c in cells]
  if all(v=="" for v in vals):continue
  if any(c.ctype==xlrd.XL_CELL_ERROR for c in cells):raise ValueError(f"Errore cella riga {i+1}")
  code,description,unit,price=vals
  if not all(isinstance(v,str) and v.strip() for v in [code,description,unit]):raise ValueError(f"Verificare mappatura, sottovoci e celle unite riga {i+1}")
  code=code.strip()
  if code in seen:raise ValueError(f"Duplicato {code}")
  if isinstance(price,str) and "," in price:price=price.strip().replace(".","").replace(",",".")
  amount=Decimal(str(price));cents=amount*100
  if not amount.is_finite() or amount<0 or cents!=cents.to_integral_value() or cents>9007199254740991:raise ValueError(f"Prezzo non valido riga {i+1}")
  seen.add(code);rows.append(dict(code=code,description=description.strip(),unit=unit.strip(),price_cents=int(cents),source_sheet=s.name,source_row=i+1))
 if not rows:raise ValueError("Nessuna voce")
 data=json.loads((ROOT/"data/sicilia.json").read_text(encoding="utf-8"));data.update(approval="candidate",source_sha256=hashlib.sha256(raw).hexdigest(),reviewed_at=None,rows=rows)
 with a.output.open("x",encoding="utf-8") as out:json.dump(data,out,ensure_ascii=False,indent=2)
 print(len(rows),"voci candidate; rettifiche e copertura da verificare")
if __name__=="__main__":main()
