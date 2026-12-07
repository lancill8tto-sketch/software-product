"""Inventory official downloadable candidates without claiming approval or availability."""
import argparse, json, pathlib, re
from urllib.parse import urlsplit
ROOT=pathlib.Path(__file__).resolve().parents[1]
EXT=re.compile(r"\.(xlsx?|xlsm|csv|xml|zip|ods|dcf|xpwe|pdf)(?:$|\?)",re.I)
KEY=re.compile(r"prezzar|elenco.?prezz|tariff|listino",re.I)
def main():
 p=argparse.ArgumentParser();p.add_argument("report",type=pathlib.Path);p.add_argument("output",type=pathlib.Path);a=p.parse_args()
 registry=json.loads((ROOT/"data/territories.json").read_text(encoding="utf-8"));report=json.loads(a.report.read_text(encoding="utf-8"));rows={r["id"]:r for r in report["territories"]}
 assert len(registry["territories"])==21 and set(rows)=={t["id"] for t in registry["territories"]}
 result=[]
 for t in registry["territories"]:
  r=rows[t["id"]];candidates={}
  hosts={urlsplit(u).hostname for u in [t["url"],*t.get("files",[]),*t.get("alternatives",[])]}
  def add(u,label,origin,verified_observation=False):
   if urlsplit(u).scheme!="https":return
   if not EXT.search(u):return
   if not KEY.search(label+" "+u):return
   candidates[u]=dict(url=u,label=label,observed_on=origin,host_matches_registry=urlsplit(u).hostname in hosts,download_observed=verified_observation,status="candidate_review_required")
  for u in [t["url"],*t.get("files",[])]:add(u,"Prezzario registrato",t["url"])
  for check in r.get("checks",[]):
   if "fingerprint" not in check:continue
   if check.get("kind")=="binary":add(check["url"],"Prezzario registrato",check["url"],True)
   for link in check.get("links",[]):add(link["url"],link["label"],check["url"])
  files=sorted(candidates.values(),key=lambda x:(not x["download_observed"],not x["host_matches_registry"],not bool(re.search(r"\.xlsx?(?:$|\?)",x["url"],re.I)),x["url"]))
  result.append(dict(id=t["id"],territory=t["name"],source=t["url"],candidate_count=len(files),candidates=files,approved_catalog=False))
  print(t["id"],"candidate files",len(files),"observed downloads",sum(x["download_observed"] for x in files))
 a.output.write_text(json.dumps(dict(schema=1,source_report=report.get("checked_at"),territories=result,approval="none"),ensure_ascii=False,indent=2),encoding="utf-8")
 print("Territories with candidate file links",sum(bool(r["candidates"]) for r in result),"/21")
if __name__=="__main__":main()
