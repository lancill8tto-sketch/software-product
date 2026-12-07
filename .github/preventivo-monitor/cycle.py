"""Bounded weekly recovery; never counts prior-week observations as current."""
import argparse, datetime as dt, json, pathlib, subprocess, sys
ROOT=pathlib.Path(__file__).resolve().parent
MAX_ATTEMPTS=36
def week_key(now):
 return (now.date()-dt.timedelta(days=now.weekday())).isoformat()
def coverage(report):
 rows=report.get("territories",[])
 return len({r["id"] for r in rows if r.get("primary_reachable") or r.get("institutional_fallback_reachable")})
def plan(report,now):
 key=week_key(now)
 if report.get("cycle_key")==key:
  if coverage(report)==21 or report.get("cycle_closed") or report.get("attempts",0)>=MAX_ATTEMPTS:return "skip"
  return "retry"
 # Migrate an already completed legacy cycle without recontacting its sources.
 start=report.get("cycle_started_at") or report.get("checked_at")
 if not report.get("cycle_key") and start and start[:10]==key and coverage(report)==21:return "skip"
 return "fresh"
def read(path):
 return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
def main():
 p=argparse.ArgumentParser();p.add_argument("--previous",type=pathlib.Path,required=True);p.add_argument("--out",type=pathlib.Path,required=True);p.add_argument("--github-output",type=pathlib.Path,required=True);p.add_argument("--final-slot",action="store_true");a=p.parse_args()
 now=dt.datetime.now(dt.timezone.utc);last=read(a.previous/"report.json");mode=plan(last,now);key=week_key(now)
 with a.github_output.open("a",encoding="utf-8") as out:out.write("performed="+("false" if mode=="skip" else "true")+"\n")
 if mode=="skip":
  print("Ciclo "+key+" già concluso: nessuna richiesta ai portali. Copertura registrata "+str(coverage(last))+"/21.")
  return
 a.out.mkdir(parents=True,exist_ok=True)
 if mode=="retry":
  baseline=a.previous/"baseline.json"
  if not baseline.is_file():raise ValueError("Baseline del ciclo non disponibile: recupero interrotto per evitare confronti errati")
  previous=read(baseline)
  attempts=last["attempts"]+1
 else:
  previous=last
  attempts=1
 baseline=a.out/"baseline.json";baseline.write_text(json.dumps(previous,ensure_ascii=False),encoding="utf-8")
 cmd=[sys.executable,str(ROOT/"monitor.py"),"--previous",str(baseline),"--out",str(a.out)]
 if mode=="retry":cmd.extend(["--retry-report",str(a.previous/"report.json")])
 subprocess.run(cmd,check=True)
 report=read(a.out/"report.json")
 count=coverage(report)
 final=a.final_slot or attempts>=MAX_ATTEMPTS
 closed=count==21 or final
 report.update(cycle_key=key,attempts=attempts,cycle_closed=closed,coverage_count=count,recovery_status="coverage_complete" if count==21 else "limit_reached" if final else "retry_pending")
 (a.out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
 with (a.out/"report.md").open("a",encoding="utf-8") as f:f.write(f"\nCiclo {key} · tentativo {attempts}/{MAX_ATTEMPTS} · copertura {count}/21 · stato {report['recovery_status']}.\n")
 with a.github_output.open("a",encoding="utf-8") as out:
  out.write("final_review="+("true" if closed and (report["requires_review"] or count!=21) else "false")+"\n")
  out.write("retry_pending="+("true" if not closed else "false")+"\n")
if __name__=="__main__":main()
