import copy
import unittest
from atribucion import evaluar


class AttributionTests(unittest.TestCase):
    def setUp(self):
        self.graph = {'revision': 'sha256:revision-prueba',
                      'extraccion_exhaustiva_verificada': True,
                      'atribucion_diagnosticos_verificada': True,
                      'universo_busqueda_verificado': True,
                      'ambitos_busqueda': ['validacion'],
                      'ambitos': {
                          'validacion': {'completo': True, 'dependencias_exhaustivas': True,
                                         'depende_de': ['requisitos']},
                          'requisitos': {'completo': True, 'dependencias_exhaustivas': True,
                                         'depende_de': []},
                          'independiente': {'completo': True, 'dependencias_exhaustivas': True,
                                            'depende_de': [], 'diagnosticos': [{'id': 'error'}]}}}
        self.query = {'revision': 'sha256:revision-prueba', 'raices': ['validacion']}

    def test_independent_error_does_not_block_certified_closure(self):
        self.assertTrue(evaluar(self.query, self.graph)['evaluable'])

    def test_error_in_transitive_dependency_blocks(self):
        self.graph['ambitos']['requisitos']['diagnosticos'] = [{'id': 'vinculo'}]
        self.assertIn('diagnostico:vinculo', evaluar(self.query, self.graph)['motivos'])

    def test_unproven_independence_inside_scope_blocks(self):
        self.graph['ambitos']['requisitos']['diagnosticos'] = [{'id': 'd', 'puede_afectar': False}]
        self.assertFalse(evaluar(self.query, self.graph)['evaluable'])
        self.graph['ambitos']['requisitos']['diagnosticos'][0]['independencia_verificada'] = True
        self.assertTrue(evaluar(self.query, self.graph)['evaluable'])

    def test_missing_dependency_blocks(self):
        self.graph['ambitos']['validacion']['depende_de'].append('ausente')
        self.assertIn('ambito_ausente:ausente', evaluar(self.query, self.graph)['motivos'])

    def test_declaration_is_not_proof(self):
        self.graph['extraccion_exhaustiva_verificada'] = False
        self.assertFalse(evaluar(self.query, self.graph)['evaluable'])

    def test_absence_requires_complete_universe(self):
        q = dict(self.query, busqueda_ausencia=True)
        self.graph['ambitos_busqueda'].append('independiente')
        self.assertIn('busqueda_no_cubre_universo', evaluar(q, self.graph)['motivos'])

    def test_stale_revision_and_unattributed_errors_block(self):
        self.graph['atribucion_diagnosticos_verificada'] = False
        result = evaluar(dict(self.query, revision='sha256:otro'), self.graph)
        self.assertEqual(set(result['motivos']), {'revision_no_coincide', 'atribucion_no_verificada'})

    def test_cycles_are_finite_and_unknown_dependency_blocks(self):
        self.graph['ambitos']['requisitos']['depende_de'] = ['validacion']
        self.graph['ambitos']['requisitos']['dependencias_exhaustivas'] = False
        result = evaluar(self.query, self.graph)
        self.assertEqual(result['ambitos_visitados'], ['requisitos', 'validacion'])
        self.assertFalse(result['evaluable'])


if __name__ == '__main__':
    unittest.main()
