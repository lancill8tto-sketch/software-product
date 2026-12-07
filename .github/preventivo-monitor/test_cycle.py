import datetime as dt, unittest
from cycle import plan,coverage,week_key,MAX_ATTEMPTS
NOW=dt.datetime(2026,12,7,9,tzinfo=dt.timezone.utc)
def report(n,**kw):
 return dict(territories=[dict(id=str(i),primary_reachable=i<n,institutional_fallback_reachable=False) for i in range(21)],**kw)
class CycleTest(unittest.TestCase):
 def test_fresh(self):
  self.assertEqual(plan(report(21,cycle_key="2026-11-30"),NOW),"fresh")
 def test_retry(self):
  self.assertEqual(plan(report(20,cycle_key="2026-12-07",attempts=2),NOW),"retry")
 def test_complete(self):
  self.assertEqual(plan(report(21,cycle_key="2026-12-07",attempts=1),NOW),"skip")
 def test_limit(self):
  self.assertEqual(plan(report(20,cycle_key="2026-12-07",attempts=MAX_ATTEMPTS),NOW),"skip")
  self.assertEqual(plan(report(20,cycle_key="2026-12-07",cycle_closed=True),NOW),"skip")
 def test_legacy(self):
  self.assertEqual(plan(report(21,cycle_started_at="2026-12-07T08:00:00+00:00"),NOW),"skip")
 def test_alternative(self):
  r=report(20);r["territories"][-1]["institutional_fallback_reachable"]=True
  self.assertEqual(coverage(r),21)
if __name__=="__main__":unittest.main()
