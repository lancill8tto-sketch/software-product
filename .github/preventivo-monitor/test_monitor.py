import unittest
from monitor import Extract, compare, digest, run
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
if __name__=="__main__":unittest.main()
