"""Contratos de regresión sobre las salidas reales de los dos grupos de casos."""
import argparse
import hashlib
import json
from pathlib import Path
from certificar import certificar,evaluar

HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--anteriores',type=Path,default=HERE.parent/'errores-parciales'/'casos')
a=p.parse_args()
cases=json.loads((HERE/'resultados-certificados.json').read_text(encoding='utf8'))['casos']
def states(case,rule):
    return [x['estado'] for x in cases[case]['resultados'] if x['regla']==rule]
def t02(case,name):
    return next(x for x in cases[case]['resultados'] if x['regla']=='T02' and x['contexto']==name)['estado']
def e01(case,role):
    return [x['estado'] for x in cases[case]['resultados'] if x['regla']=='E01' and x['contexto'].endswith('/'+role)]

assert len(cases)==20,len(cases)
assert t02('base','Requisitos::autonomia')=='cumple'
assert t02('base','Requisitos::pendienteVerificacion')=='incumple'
assert t02('error_independiente','Requisitos::autonomia')=='cumple'
assert t02('error_independiente','Requisitos::pendienteVerificacion')=='no_evaluable'
assert all(x=='cumple' for x in states('error_independiente','E01'))
assert e01('colision','componente')==['no_evaluable']
assert e01('colision_invertida','componente')==['no_evaluable']
assert e01('nombre_cualificado','componente')==['cumple']
assert t02('colision_requisito','R::autonomia')=='no_evaluable'
assert e01('colision_requisito','requisito_verificado')==['no_evaluable']
assert t02('error_verificacion','R::autonomia')=='no_evaluable'
assert e01('error_verificacion','requisito_verificado')==['incumple']
assert t02('vinculo_no_resuelto','Requisitos::autonomia')=='no_evaluable'
assert 'incumple' in states('vinculo_no_resuelto','E01')
assert all(x=='no_evaluable' for x in states('dependencia_faltante','T02'))
assert all(x=='no_evaluable' for x in states('sintaxis_independiente','T02'))
assert e01('privada_no_reexportada','componente')==['incumple']
assert e01('publica_reexportada','componente')==['cumple']
assert t02('dependencia_recuperada','Requisitos::pendienteVerificacion')=='cumple'
for case,report in cases.items():
    cert=report['certificado']
    manifest=(HERE/'casos'/case/'revision.json')
    if not manifest.is_file():manifest=a.anteriores/case/'revision.json'
    assert manifest.is_file(),case
    assert cert['revision'].startswith('sha256:')
    assert cert['procedencia']['jar_sha256'] and cert['procedencia']['extractor_sha256']
    assert cert['procedencia']['extractor_sha256']==hashlib.sha256((HERE/'ExtractScope.java').read_bytes()).hexdigest()
    model_bytes=json.dumps(report['modelo'],ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
    assert cert['procedencia']['modelo_sha256']==hashlib.sha256(model_bytes).hexdigest()
    assert cert['diagnosticos_atribuidos'] is not None
    recomputed=certificar(manifest,report['modelo'],jar_sha256=cert['procedencia']['jar_sha256'],
                          library_sha256=cert['procedencia']['biblioteca_sha256'],
                          extractor_sha256=cert['procedencia']['extractor_sha256'])
    public={k:v for k,v in recomputed.items() if not k.startswith('_')}
    assert public==cert,case
    policy=json.loads(manifest.read_text(encoding='utf8'))['politica_t02']
    assert evaluar(recomputed,policy)==report['resultados'],case
print(f'{len(cases)} revisiones reales verificadas')
