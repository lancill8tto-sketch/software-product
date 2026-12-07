import unittest
from unittest.mock import patch
from refresh import inspect,check
class Test(unittest.TestCase):
 def test_signatures(self):
  self.assertEqual(inspect(b"%PDF-1.4","pdf"),"pdf")
  with self.assertRaises(ValueError):inspect(b"<html>","xlsx")
 def test_no_promotion_without_approval(self):
  t={"id":"x","name":"X","official_page":"https://example.invalid","primary":[{"url":"https://example.invalid/file","format":"pdf","edition":"2026"}],"secondary":[],"strategy":"direct","historical":False,"scope_unverified":False,"evidence":[],"approved":None}
  with patch("refresh.discover",return_value=([],[])),patch("refresh.fetch",return_value=(b"%PDF-1.4","https://example.invalid/file")):
   row=check(t,{},"2026-12-07T12:00:00Z")
   self.assertEqual(row["acquisition"],"institutional_candidate");self.assertEqual(row["status"],"blocked")
   t["approved"]={"kind":"official","reuse_approved":True,"technical_review":True,"scope_review":True,"valid_from":"2026-01-01","valid_until":"2026-12-31","sha256":[row["latest_downloads"][0]["sha256"]],"catalog_imported":True,"approval_reference":"fixture","edition":"2026"}
   self.assertEqual(check(t,row,"2026-12-07T12:00:00Z")["status"],"official")
   t["approved"]["sha256"]=["a"*64]
   self.assertEqual(check(t,row,"2026-12-07T12:00:00Z")["status"],"blocked")
  with patch("refresh.discover",return_value=([],[])),patch("refresh.fetch",side_effect=TimeoutError()):
   r=check(t,row,"2026-12-07T12:00:00Z");self.assertEqual(r["status"],"blocked");self.assertEqual(r["last_success"],row["last_success"])
if __name__=="__main__":unittest.main()
