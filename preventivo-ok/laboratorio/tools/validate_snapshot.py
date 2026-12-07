import json,pathlib,urllib.parse
root=pathlib.Path(__file__).resolve().parents[1]
registry=json.loads((root/"data/territories.json").read_text(encoding="utf-8"))
data=json.loads((root/"data/national-snapshot.json").read_text(encoding="utf-8"))
assert data["schema"]==1 and data["source"] and data["observed_at"]
rows=data["territories"]
assert len(rows)==21 and {r["id"] for r in rows}=={r["id"] for r in registry["territories"]}
for r in rows:
 assert r["approved_catalog"] is False
 assert urllib.parse.urlsplit(r["source"]).scheme=="https"
 for e in r["entries"]:
  assert urllib.parse.urlsplit(e["url"]).scheme=="https"
  assert e["status"] in {"institutional_route","file_edition_unverified","file_candidate","clarification","registered_unreachable","binary_observed","portal_route","official_linked_folder_candidate","extension_act","document_candidate","act_candidate","file_sharing_candidate"}
 print(r["id"],len(r["entries"]),"selected references; not approved")
print("Snapshot structure PASS; coverage of selected links",sum(bool(r["entries"]) for r in rows),"/21; catalog approval 0/21")
