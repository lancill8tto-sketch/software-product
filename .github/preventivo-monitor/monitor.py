"""Read-only public-source monitor. No updates to production price catalogs."""
import argparse, concurrent.futures, datetime as dt, hashlib, html.parser, json, pathlib, re, urllib.parse, urllib.request, urllib.error, time
ROOT=pathlib.Path(__file__).resolve().parent
LIMIT=80*1024*1024
KEY=re.compile(r"prezzar|prezzi|tariff|rettific|prorog|decret|deliber|edizion|aggiorn|elenco|validit|vigente|\b20[2-9]\d\b",re.I)
DOC=re.compile(r"\.(pdf|xlsx?|xlsm|csv|xml|zip|ods|dcf|xpwe)(?:$|\?)",re.I)
def norm(s):return " ".join(s.split())
class Extract(html.parser.HTMLParser):
 def __init__(self,url):
  super().__init__(convert_charrefs=True);self.url=url;self.links=[];self.lines=[];self.skip=0;self.a=None;self.buf=[]
 def handle_starttag(self,tag,attrs):
  if tag in ("script","style","noscript"):self.skip+=1
  if tag=="a" and not self.skip:self.a=dict(attrs).get("href","");self.buf=[]
 def handle_endtag(self,tag):
  if tag in ("script","style","noscript") and self.skip:self.skip-=1
  if tag=="a" and self.a is not None:
   label=norm(" ".join(self.buf));u=urllib.parse.urljoin(self.url,self.a)
   if urllib.parse.urlsplit(u).scheme=="https" and (KEY.search(label+" "+u) or DOC.search(u)):self.links.append((label,u.split("#",1)[0]))
   self.a=None
 def handle_data(self,text):
  if self.skip:return
  text=norm(text)
  if text and KEY.search(text):self.lines.append(text)
  if self.a is not None:self.buf.append(text)
class SafeRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  if urllib.parse.urlsplit(newurl).scheme!="https":raise ValueError("Redirect non HTTPS")
  return super().redirect_request(req,fp,code,msg,headers,newurl)
OPENER=urllib.request.build_opener(SafeRedirect())
def digest(b):return hashlib.sha256(b).hexdigest()
def get(url):
 req=urllib.request.Request(url,headers={"User-Agent":"MYTICS-PreventivoOK-source-monitor/1.0","Accept":"*/*"})
 with OPENER.open(req,timeout=25) as r:
  if urllib.parse.urlsplit(r.geturl()).scheme!="https":raise ValueError("URL finale non HTTPS")
  b=r.read(LIMIT+1)
  if len(b)>LIMIT:raise ValueError("Limite dimensione superato")
  if not b:raise ValueError("Risposta vuota")
  typ=r.headers.get_content_type();final=r.geturl()
  out={"url":url,"final_url":final,"bytes":len(b),"content_type":typ,"sha256":digest(b)}
  if b.startswith(b"%PDF-") or b.startswith(bytes.fromhex("d0cf11e0a1b11ae1")) or b.startswith(b"PK\x03\x04"):out["kind"]="binary";out["fingerprint"]=out["sha256"]
  elif typ in ("text/html","application/xhtml+xml"):
   p=Extract(final);p.feed(b.decode(r.headers.get_content_charset() or "utf-8",errors="replace"));links=sorted(set(p.links));lines=sorted(set(p.lines))
   out.update(kind="page",links=[{"label":x,"url":y} for x,y in links],relevant_text=lines[:300],fingerprint=digest(json.dumps([links,lines],ensure_ascii=False).encode()),needs_manual_discovery=not bool(links or lines))
  else:raise ValueError("Formato inatteso: "+typ)
  return out
def probe(url):
 for attempt in range(2):
  try:return get(url)
  except Exception as e:
   retry=not isinstance(e,urllib.error.HTTPError) or e.code in (408,429,500,502,503,504)
   if attempt==0 and retry and not isinstance(e,ValueError):
    time.sleep(2);continue
   return {"url":url,"error":type(e).__name__+": "+str(e)[:350]}
def alternatives(source,primary,check=probe):
 if "error" not in primary:return [],[]
 # A secondary information page is never counted as a replacement for the official price list.
 candidates=[check(u) for u in source.get("alternatives",[])]
 discovery=[check(u) for u in source.get("discovery_sources",[])]
 return candidates,discovery
def compare(now,old):
 if "error" in now:return "unreachable"
 if not old or "fingerprint" not in old:return "baseline"
 if now["fingerprint"]!=old["fingerprint"] or now["final_url"]!=old["final_url"]:return "changed"
 return "unchanged"
def successful_observations(first):
 return {x["url"]:x for field in ("checks","institutional_evidence","discovery") for x in first.get(field,[]) if "fingerprint" in x}
def run(source,previous,today,first=None):
 prior=previous.get(source["id"],{})
 saved=successful_observations(first or {})
 def check(url):
  if url in saved:return saved[url]
  result=probe(url)
  return dict(result,observed_at=dt.datetime.now(dt.timezone.utc).isoformat())
 checks=[check(url) for url in [source["url"],*source.get("files",[])]]
 alt,discovery=alternatives(source,checks[0],check)
 checks.extend(alt)
 evidence=[check(u) for u in source.get("institutional_evidence",[])] if "error" in checks[0] else []
 old={x["url"]:x for x in prior.get("last_successful",[])}
 statuses=[compare(x,old.get(x["url"])) for x in checks]
 last=dict(old)
 for x in checks+evidence:
  if "fingerprint" in x:last[x["url"]]=x
 notes=[]
 if "error" in checks[0] and any("fingerprint" in a for a in alt):notes.append("Fonte primaria non raggiungibile; alternativa istituzionale raggiunta, verificare copertura e rettifiche")
 if evidence and source.get("evidence_scope"):notes.append(source["evidence_scope"])
 if evidence:notes.append("Riscontro istituzionale separato: "+", ".join(e["url"]+" ("+("non raggiungibile" if "error" in e else "raggiungibile")+")" for e in evidence))
 if alt and source.get("alternative_scope"):notes.append(source["alternative_scope"])
 if discovery:notes.append("Fonti di orientamento controllate separatamente; non autorizzano prezzi o PASS della fonte primaria")
 for item in checks:
  if "error" in item:notes.append(item["url"]+": "+item["error"])
 if source["mode"]=="dynamic":notes.append("Portale dinamico: verificare export e decreti; sola pagina non prova assenza di aggiornamenti")
 if source["mode"]=="edition_specific":notes.append("Link legato a edizione: verificare nuova annualità sul portale ufficiale e nell'indice MIT")
 if any(x.get("needs_manual_discovery") for x in checks):notes.append("Contenuto non estraibile con parser statico")
 if source.get("known_valid_until") and today>=source["known_valid_until"]:notes.append("Scadenza nota raggiunta: verificare nuovo atto prima di qualsiasi confronto")
 for x in checks[1:]:
  if x["url"] in source.get("files",[]) and source.get("known_file_sha256") and x.get("sha256") and x["sha256"]!=source["known_file_sha256"]:notes.append("File sorgente diverso dalla copia acquisita: revisione obbligatoria")
 return dict(id=source["id"],name=source["name"],mode=source["mode"],statuses=statuses,checks=checks,discovery=discovery,institutional_evidence=evidence,primary_reachable="fingerprint" in checks[0],institutional_fallback_reachable=any("fingerprint" in a for a in alt+evidence),last_successful=list(last.values()),reused_same_cycle=len(saved.keys() & {x["url"] for x in checks+evidence+discovery}),notes=notes,approved_catalog_updated=False)
def main():
 p=argparse.ArgumentParser();p.add_argument("--previous",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path,required=True);p.add_argument("--retry-report",type=pathlib.Path);a=p.parse_args()
 cfg=json.loads((ROOT/"sources.json").read_text());sources=cfg["territories"];assert len(sources)==21 and len({x["id"] for x in sources})==21
 old=json.loads(a.previous.read_text()) if a.previous and a.previous.is_file() else {}
 previous={x["id"]:x for x in old.get("territories",[])}
 today=dt.datetime.now(dt.timezone.utc).date().isoformat()
 first=json.loads(a.retry_report.read_text()) if a.retry_report else {}
 first_rows={x["id"]:x for x in first.get("territories",[])}
 if first and (first.get("schema")!=1 or set(first_rows)!={s["id"] for s in sources}):raise ValueError("Rapporto iniziale incompleto")
 index=first.get("directory",{})
 if "fingerprint" not in index or index.get("url")!=cfg["directory"]:index=probe(cfg["directory"])
 index_status=compare(index,old.get("directory_last_successful"));index_last=index if "fingerprint" in index else old.get("directory_last_successful")
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(lambda s:run(s,previous,today,first_rows.get(s["id"])),sources))
 alert=index_status in ("changed","unreachable") or any(any(s in ("changed","unreachable") for s in r["statuses"]) for r in rows) or any(r["notes"] and any("Scadenza" in n or "diverso" in n for n in r["notes"]) for r in rows)
 report=dict(schema=1,checked_at=dt.datetime.now(dt.timezone.utc).isoformat(),directory=index,directory_status=index_status,directory_last_successful=index_last,territories=rows,requires_review=alert,baseline_available=bool(old),production_changed=False,cycle_started_at=first.get("cycle_started_at") or first.get("checked_at") or dt.datetime.now(dt.timezone.utc).isoformat(),targeted_retry=bool(first))
 a.out.mkdir(parents=True,exist_ok=True);(a.out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
 lines=["# PREVENTIVO OK — monitoraggio nazionale",f"Controllo {report['checked_at']} UTC",f"Indice MIT: {index_status}","Nessun catalogo produttivo modificato. 'Unchanged' significa solo che la fonte controllata non mostra variazioni rilevate.","| Territorio | Esito fonte | Limiti |","|---|---|---|"]
 for r in rows:lines.append("| "+r["name"]+" | "+", ".join(r["statuses"])+" | "+"; ".join(r["notes"]).replace("|","/").replace("\n"," ")+" |")
 lines+=["",f"Osservazioni positive riutilizzate nello stesso ciclo: {sum(r['reused_same_cycle'] for r in rows)}",f"Fonti primarie raggiungibili: {sum(r['primary_reachable'] for r in rows)}/{len(rows)}",f"Riscontri istituzionali alternativi raggiungibili tra i primari non raggiungibili: {sum(not r['primary_reachable'] and r['institutional_fallback_reachable'] for r in rows)}",f"Territori con almeno un riferimento istituzionale raggiungibile (non copertura cataloghi): {sum(r['primary_reachable'] or r['institutional_fallback_reachable'] for r in rows)}/{len(rows)}","Esito: "+("VERIFICA NECESSARIA" if alert else "Nessuna variazione rilevata nei controlli configurati"),"La verifica di vigenza, rettifiche, prezzi e riuso richiede approvazione separata."]
 (a.out/"report.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
 print("\n".join(lines))
if __name__=="__main__":main()
