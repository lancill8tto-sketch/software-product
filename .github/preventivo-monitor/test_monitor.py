import unittest
from monitor import Extract, compare, digest, run, alternatives
from unittest.mock import patch
class MonitorTest(unittest.TestCase):
 def test_changes(self):
  old={"fingerprint":"a","final_url":"https://example.test/a"}
  self.assertEqual(compare(old,old),"unchanged")
  self.assertEqual(compare(dict(old,fingerprint="b"),old),"changed")
  self.assertEqual(compare({"error":"timeout"},old),"unreachable")
  self.assertEqual(compare(old,None),"baseline")
 def test_links(self):
  p=Extract("https://example.test/");p.feed('<a href="/prezzario.xlsx">Edizione 2026</a><script>prezzario</script>')
  self.assertEqual(p.links,[("Edizione 2026","https://example.test/prezzario.xlsx")])
 def test_last_success(self):
  x={"url":"https://example.test/","fingerprint":"a","final_url":"https://example.test/"}
  s={"id":"test","name":"Test","url":x["url"],"mode":"page"}
  with patch("monitor.probe",return_value={"url":x["url"],"error":"timeout"}):
   r=run(s,{"test":{"last_successful":[x]}},"2026-12-07")
  self.assertEqual(r["last_successful"],[x])
  self.assertFalse(r["approved_catalog_updated"])
 def test_alternatives_do_not_hide_primary_failure(self):
  s={"id":"test","name":"Test","url":"https://example.test/primary","mode":"page","alternatives":["https://example.test/alt"],"discovery_sources":["https://example.test/info"]}
  with patch("monitor.probe",side_effect=lambda u: {"url":u,"error":"timeout"} if u.endswith("primary") else {"url":u,"fingerprint":"a","final_url":u}):
   r=run(s,{},"2026-12-07")
  self.assertEqual(r["statuses"],["unreachable","baseline"])
  self.assertEqual(len(r["discovery"]),1)
  self.assertFalse(r["primary_reachable"])
  self.assertTrue(r["institutional_fallback_reachable"])
  self.assertFalse(r["approved_catalog_updated"])
 def test_targeted_retry_reuses_success_and_preserves_weekly_comparison(self):
  good={"url":"https://example.test/primary","fingerprint":"new","final_url":"https://example.test/primary"}
  old=dict(good,fingerprint="old")
  file="https://example.test/file.xlsx"
  source={"id":"test","name":"Test","url":good["url"],"mode":"page","files":[file]}
  first={"checks":[good,{"url":file,"error":"timeout"}]}
  recovered={"url":file,"fingerprint":"f","final_url":file}
  with patch("monitor.probe",return_value=recovered) as probe:
   r=run(source,{"test":{"last_successful":[old]}},"2026-12-07",first)
   probe.assert_called_once_with(file)
  self.assertEqual(r["statuses"],["changed","baseline"])
  self.assertEqual(r["reused_same_cycle"],1)
  self.assertFalse(r["approved_catalog_updated"])
 def test_old_success_is_not_current_reachability(self):
  url="https://example.test/primary"
  good={"url":url,"fingerprint":"a","final_url":url}
  source={"id":"test","name":"Test","url":url,"mode":"page"}
  with patch("monitor.probe",return_value={"url":url,"error":"timeout"}):
   r=run(source,{"test":{"last_successful":[good]}},"2026-12-07",{"checks":[{"url":url,"error":"timeout"}]})
  self.assertFalse(r["primary_reachable"])
  self.assertEqual(r["statuses"],["unreachable"])
if __name__=="__main__":unittest.main()
