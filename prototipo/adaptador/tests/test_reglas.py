import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("analizar", BASE/"analizar.py")
a=importlib.util.module_from_spec(spec); spec.loader.exec_module(a)

class RuleTests(unittest.TestCase):
    def setUp(self):
        self.req={"id":"r","tipo":"RequirementUsage","nombre_cualificado":"D::r","archivo":"m.sysml","posicion":{"desplazamiento":0,"longitud":10}}
        self.ref={"id":"s/componente","relacion":"s","rol":"componente","destino":None,"estado":"no_resuelta","archivo":"m.sysml","posicion":{"desplazamiento":10,"longitud":20}}
        self.issue={"severidad":"ERROR","codigo":"org.eclipse.xtext.diagnostics.Diagnostic.Linking","mensaje":"Couldn't resolve reference to Element 'missing'.","archivo":"m.sysml","posicion":{"desplazamiento":20}}
        self.model={"elementos":[self.req],"relaciones":[],"referencias":[self.ref],"diagnosticos":[self.issue]}
        self.scope={"declarado_completo":True,"faltantes":[]}
    def results(self): return a.evaluate(self.model,self.scope,["D::r"])[0]
    def test_closed_scope_invalid(self): self.assertEqual(self.results()[0]["estado"],"incumple")
    def test_missing_dependency_prevents_invalid(self):
        self.scope["faltantes"]=["ext.sysml"]
        results=self.results()
        self.assertEqual([r["estado"] for r in results],["no_evaluable","no_evaluable"])
        self.assertEqual(results[0]["evidencia"]["archivos_faltantes"],["ext.sysml"])
        self.assertEqual(results[1]["evidencia"]["archivos_faltantes"],["ext.sysml"])
    def test_no_assertion_no_invalid(self):
        self.scope["declarado_completo"]=False
        self.assertEqual(self.results()[0]["estado"],"no_evaluable")
    def test_unresolved_import_prevents_invalid(self):
        self.model["diagnosticos"].append({"severidad":"ERROR","codigo":"org.eclipse.xtext.diagnostics.Diagnostic.Linking","mensaje":"Couldn't resolve reference to Namespace 'P'.","archivo":"m.sysml","posicion":{"desplazamiento":2}})
        self.assertEqual(self.results()[0]["estado"],"no_evaluable")
    def test_ambiguous_two_endpoints_no_false_error(self):
        self.model["referencias"].append(dict(self.ref,id="s/requisito",rol="requisito"))
        self.assertTrue(all(r["estado"]=="no_evaluable" for r in self.results()))
    def test_unrepresented_target_is_not_invalid(self):
        self.ref["estado"]="no_representada"
        self.assertEqual(self.results()[0]["estado"],"no_evaluable")
    def test_resolved_reference_is_not_accepted_when_file_missing(self):
        self.ref["estado"]="resuelta";self.ref["destino"]="r";self.model["diagnosticos"]=[]
        self.scope["faltantes"]=["sombra.sysml"]
        self.assertEqual(self.results()[0]["estado"],"no_evaluable")
    def test_resolved_reference_is_not_accepted_when_import_missing(self):
        self.ref["estado"]="resuelta";self.ref["destino"]="r"
        self.model["diagnosticos"]=[{"severidad":"ERROR","codigo":"org.eclipse.xtext.diagnostics.Diagnostic.Linking","mensaje":"Couldn't resolve reference to Namespace 'Sombra'.","archivo":"m.sysml","posicion":{"desplazamiento":2}}]
        self.assertEqual(self.results()[0]["estado"],"no_evaluable")
    def test_duplicate_name_warning_blocks_confident_result(self):
        self.ref["estado"]="resuelta";self.ref["destino"]="r"
        self.model["diagnosticos"]=[{"severidad":"WARNING","codigo":"validateNamespaceDistinguishablity","mensaje":"Duplicate of other owned member name","archivo":"m.sysml","posicion":{"desplazamiento":5}}]
        self.model["relaciones"]=[{"id":"v","tipo":"verificacion","requisito":"r","caso_verificacion":"c"}]
        self.assertEqual([r["estado"] for r in self.results()],["no_evaluable","no_evaluable"])
    def test_t02_unresolved_verification_not_missing(self):
        self.model["diagnosticos"]=[];self.model["referencias"]=[]
        self.model["relaciones"]=[{"id":"v","tipo":"verificacion","requisito":None,"caso_verificacion":"c"}]
        self.assertEqual(self.results()[-1]["estado"],"no_evaluable")
    def test_t02_empty_policy_does_not_create_obligation(self):
        self.assertFalse(any(r["regla"]=="T02" for r in a.evaluate(self.model,self.scope,[])[0]))
    def test_syntax_error_never_yields_favorable(self):
        self.model["diagnosticos"]=[dict(self.issue,codigo="org.eclipse.xtext.diagnostics.Diagnostic.Syntax")]
        self.assertTrue(all(r["estado"]=="no_evaluable" for r in self.results()))
    def test_revision_identity_uses_names_and_content(self):
        with tempfile.TemporaryDirectory(dir=".") as folder:
            root=Path(folder);(root/'m.sysml').write_text('package M {}',encoding='utf8')
            manifest=root/'revision.json';manifest.write_text(json.dumps({"archivos":["m.sysml"],"ambito_completo":True,"politica_t02":[]}))
            first=a.prepare(manifest)[3]["id_revision"]
            (root/'m.sysml').write_text('package N {}',encoding='utf8')
            self.assertNotEqual(first,a.prepare(manifest)[3]["id_revision"])
    def test_reject_file_outside_scope(self):
        with tempfile.TemporaryDirectory(dir=".") as folder:
            manifest=Path(folder)/'revision.json'; manifest.write_text(json.dumps({"archivos":["../other.sysml"],"ambito_completo":True,"politica_t02":[]}))
            with self.assertRaises(ValueError): a.prepare(manifest)

if __name__ == '__main__': unittest.main()
