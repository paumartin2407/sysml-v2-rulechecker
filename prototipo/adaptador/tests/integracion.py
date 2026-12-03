import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description="Pruebas de integración con la implementación piloto fijada")
p.add_argument('--casos',nargs='+');p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True);p.add_argument('--java',default='java');p.add_argument('--javac',default='javac')
a=p.parse_args()
expect={'valido':({'cumple'},{'cumple'}), 'multifichero':({'cumple'},{'cumple'}), 'invalido':({'cumple','incumple','no_evaluable'},{'no_evaluable'}), 'sin-verificacion':({'cumple'},{'incumple'}), 'dependencia-ausente':({'no_evaluable'},{'no_evaluable'}), 'duplicado-requisito':({'no_evaluable'},{'no_evaluable'}), 'sombra_faltante':({'no_evaluable'},{'no_evaluable'}), 'error_independiente':({'cumple'},{'no_evaluable'}), 'dependencia_faltante':({'no_evaluable'},{'no_evaluable'}), 'dependencia_recuperada':({'cumple'},{'cumple'})}
with tempfile.TemporaryDirectory(prefix='sysml-test-',dir='.') as temp:
    for case,(e01,t02) in expect.items():
        if a.casos and case not in a.casos: continue
        output=Path(temp)/(case+'.json')
        command=[sys.executable,str(ROOT/'analizar.py'),'--revision',str(ROOT/'casos'/case/'revision.json'),'--jar',a.jar,'--biblioteca',a.biblioteca,'--java',a.java,'--javac',a.javac,'--salida',str(output)]
        result=subprocess.run(command,text=True,capture_output=True,encoding='utf8',errors='replace')
        if result.returncode: raise AssertionError(f'{case}: {result.stderr}')
        report=json.loads(output.read_text(encoding='utf8'))
        by_rule=lambda rule:{r['estado'] for r in report['resultados'] if r['regla']==rule}
        assert by_rule('E01')==e01, (case,by_rule('E01'),e01)
        assert by_rule('T02')==t02, (case,by_rule('T02'),t02)
        assert report['version_esquema']=='0.1.0' and len(report['revision']['id_revision'])==71
        assert report['modelo']['bibliotecas_cargadas']==94
        assert sum(report['resumen'].values())==len(report['resultados'])
        assert len(report['hallazgos'])==sum(r['estado']!='cumple' for r in report['resultados'])
        if case in ('valido','multifichero'):
            assert len(report['modelo']['relaciones'])==2
            assert all(r['estado']=='resuelta' and r['destino'] for r in report['modelo']['referencias'])
            assert all(e['archivo'] and e['posicion']['linea'] for e in report['modelo']['elementos'])
        if case=='invalido':
            assert any(d['codigo'].endswith('.Linking') and d['posicion']['linea']==4 and d['posicion']['columna']==26 for d in report['modelo']['diagnosticos'])
        if case=='duplicado-requisito': assert any(d['codigo']=='validateNamespaceDistinguishablity' for d in report['modelo']['diagnosticos'])
        if case=='dependencia-ausente': assert report['revision']['faltantes']==['dron_def.sysml']
        print(case+': OK',flush=True)
