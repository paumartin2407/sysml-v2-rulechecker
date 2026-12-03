import importlib.util
from pathlib import Path
import unittest
p=Path(__file__).resolve().parents[1]/'comparar.py'
spec=importlib.util.spec_from_file_location('comparar',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def e(i,n='P::x',t='PartUsage'): return {'id':i,'nombre_cualificado':n,'nombre': n.split('::')[-1] if n else 'x','tipo':t}
class ComparisonTests(unittest.TestCase):
 def test_moved_position(self):
  c=m.compare([e('a@10')],[e('a@50')]);self.assertEqual(c['correspondencias'][0]['posterior'],'a@50')
 def test_duplicate_ambiguous(self):
  c=m.compare([e('a'),e('b')],[e('c')]);self.assertEqual(len(c['correspondencias']),0);self.assertEqual(len(c['indeterminadas']),1)
 def test_duplicate_with_missing_qualified_name_is_ambiguous(self):
  c=m.compare([e('a'),e('dup',None)],[e('b')]);self.assertEqual(len(c['correspondencias']),0);self.assertEqual(len(c['indeterminadas']),1)
 def test_same_short_name_distinct_scopes(self):
  c=m.compare([e('a','A::x'),e('b','B::x')],[e('c','A::x'),e('d','B::x')]);self.assertEqual(len(c['correspondencias']),2)
 def test_rename_not_guessed(self):
  c=m.compare([e('a')],[e('b','P::y')]);self.assertEqual(len(c['indeterminadas']),2)
 def test_unnamed_not_matched(self):
  c=m.compare([e('a',None)],[e('b',None)]);self.assertEqual(c['sin_nombre_anterior'],['a'])
if __name__=='__main__':unittest.main()
