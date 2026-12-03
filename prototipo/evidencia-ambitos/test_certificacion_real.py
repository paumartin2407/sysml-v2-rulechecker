"""Pruebas adversarias sobre una extracción EMF real previamente conservada."""
import copy,hashlib,json,tempfile,unittest
from pathlib import Path
from certificar import certificar,evaluar

HERE=Path(__file__).resolve().parent
CASE=HERE/'casos'/'importaciones_disjuntas'

class CertificateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data=json.loads((HERE/'resultados-certificados.json').read_text(encoding='utf8'))
        cls.real=data['casos']['importaciones_disjuntas']
    def setUp(self):
        self.model=copy.deepcopy(self.real['modelo'])
    def run_model(self,model=None,manifest=None):
        p=self.real['certificado']['procedencia']
        c=certificar(manifest or CASE/'revision.json',model or self.model,
                     jar_sha256=p['jar_sha256'],library_sha256=p['biblioteca_sha256'],
                     extractor_sha256=p['extractor_sha256'])
        return c,evaluar(c,['R::autonomia'])
    def test_real_clean_case(self):
        cert,results=self.run_model()
        self.assertFalse(cert['bloqueos'])
        self.assertEqual({x['estado'] for x in results},{'cumple'})
    def test_recursive_import_blocks_all(self):
        self.model['importaciones'][0]['recursiva']=True
        _,results=self.run_model()
        self.assertTrue(all(x['estado']=='no_evaluable' for x in results))
    def test_duplicate_owned_member_blocks_all(self):
        self.model['miembros'].append(copy.deepcopy(self.model['miembros'][1]))
        _,results=self.run_model()
        self.assertTrue(all(x['estado']=='no_evaluable' for x in results))
    def test_syntax_error_in_link_scope_blocks(self):
        self.model['diagnosticos'].append({'archivo':'validacion.sysml','severidad':'ERROR',
          'codigo':'org.eclipse.xtext.diagnostics.Diagnostic.Syntax',
          'mensaje':'syntax','posicion':{'desplazamiento':80,'longitud':1}})
        _,results=self.run_model()
        self.assertTrue(all(x['estado']=='no_evaluable' for x in results))
    def test_revision_hash_changes_with_source(self):
        first,_=self.run_model()
        with tempfile.TemporaryDirectory(prefix='scope-mutation-',dir=HERE) as tmp:
            root=Path(tmp)
            manifest=json.loads((CASE/'revision.json').read_text(encoding='utf8'))
            for file in manifest['archivos']:(root/file).write_bytes((CASE/file).read_bytes())
            (root/'revision.json').write_text(json.dumps(manifest),encoding='utf8')
            (root/'a.sysml').write_text((root/'a.sysml').read_text(encoding='utf8')+'\n',encoding='utf8')
            changed,_=self.run_model(manifest=root/'revision.json')
            self.assertNotEqual(first['revision'],changed['revision'])
            self.assertIn('extraccion_no_corresponde_revision',changed['bloqueos'])

if __name__=='__main__':unittest.main()
