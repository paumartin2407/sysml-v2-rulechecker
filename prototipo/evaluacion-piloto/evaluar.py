import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
CASES = ('base','tipo_invalido','conexion_incompleta','conexion_categoria','duplicado','homonimos','error_independiente','dependencia_ausente','revision_desplazada')
p = argparse.ArgumentParser(description='Evaluación reproducible del piloto SysML')
p.add_argument('--jar', required=True); p.add_argument('--biblioteca', required=True)
p.add_argument('--java', default='java'); p.add_argument('--javac', default='javac')
p.add_argument('--casos', nargs='+', choices=CASES, default=list(CASES))
p.add_argument('--salida', required=True)
a = p.parse_args()
jar=Path(a.jar).resolve(strict=True); biblioteca=Path(a.biblioteca).resolve(strict=True)
def sha(data): return hashlib.sha256(data).hexdigest()
paths=sorted((x for x in biblioteca.rglob('*') if x.is_file() and x.suffix in ('.sysml','.kerml')),key=lambda x:x.relative_to(biblioteca).as_posix())
entries=[{'archivo':x.relative_to(biblioteca).as_posix(),'sha256':sha(x.read_bytes())} for x in paths]
lib_hash=sha(json.dumps(entries,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8'))
if sha(jar.read_bytes())!='b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350' or lib_hash!='4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f':
    raise ValueError('El JAR o la biblioteca no corresponden a la distribución fijada 0.62.0')

def replace(path, old, new):
    text=path.read_text(encoding='utf-8-sig')
    if text.count(old)!=1: raise ValueError(f'No se encuentra una única ocurrencia en {path.name}: {old}')
    path.write_text(text.replace(old,new),encoding='utf8')

def named(result, name):
    return [x for x in result['elementos'] if x.get('cualificado')==name]

def test_case(case, result):
    diag=result['diagnosticos']; errors=[x for x in diag if x['severidad']=='ERROR']; es=result['elementos']
    exists=lambda typ: any(e['tipo']==typ for e in es)
    if case in ('base','revision_desplazada','homonimos'):
        assert not errors, errors
        motor=named(result,'Arquitectura::Dron::motor')[0]
        assert any(t['nombre']=='TiposDron::Motor' and t['archivo']=='tipos.sysml' for t in motor['type'])
        masa=named(result,'Arquitectura::Dron::masa')[0]
        assert masa['owner']['nombre']=='Arquitectura::Dron'
        assert any(t['nombre']=='ScalarValues::Real' for t in masa['type'])
        connection=named(result,'Arquitectura::Dron::enlace')[0]
        assert [x['nombre'] for x in connection['source']]==['Arquitectura::Dron::control']
        assert [x['nombre'] for x in connection['target']]==['Arquitectura::Dron::motor']
        assert any(e.get('requisito_verificado',{}).get('nombre')=='Requisitos::autonomia' for e in es if isinstance(e.get('requisito_verificado'),dict))
        if case=='homonimos': assert len([e for e in es if e['nombre']=='motor'])==2
    elif case=='tipo_invalido': assert any('MotorInexistente' in x['mensaje'] for x in errors)
    elif case=='conexion_incompleta': assert any((x['codigo'] or '').endswith('.Syntax') for x in errors)
    elif case=='conexion_categoria':
        connection=named(result,'Arquitectura::Dron::enlace')[0]
        assert any(x['tipo']=='AttributeUsage' and x['nombre']=='Arquitectura::Dron::masa' for x in connection['target'])
    elif case=='duplicado': assert len([x for x in es if x.get('nombre')=='motor'])==2
    elif case=='error_independiente':
        assert any('TipoDesconocido' in x['mensaje'] for x in errors)
        assert any(e.get('requisito_verificado',{}).get('nombre')=='Requisitos::autonomia' for e in es if isinstance(e.get('requisito_verificado'),dict))
    elif case=='dependencia_ausente': assert any('TiposDron' in x['mensaje'] for x in errors)

def setup(case, dest):
    shutil.copytree(HERE/'modelo',dest)
    arch=dest/'arquitectura.sysml'
    if case=='tipo_invalido': replace(arch,'part motor : Motor;','part motor : MotorInexistente;')
    if case=='conexion_incompleta': replace(arch,'connection enlace connect control to motor;','connection enlace connect control to ;')
    if case=='conexion_categoria': replace(arch,'connection enlace connect control to motor;','connection enlace connect control to masa;')
    if case=='duplicado': replace(arch,'part motor : Motor;','part motor : Motor;\n        part motor : Motor;')
    if case=='homonimos': replace(arch,'    part dron : Dron;','    part def Alternativo { part motor; }\n    part dron : Dron;')
    if case=='error_independiente': (dest/'errores.sysml').write_text('package Errores { part roto : TipoDesconocido; }\n',encoding='utf8')
    if case=='dependencia_ausente': (dest/'tipos.sysml').unlink()
    if case=='revision_desplazada': arch.write_text('// Desplazamiento sin cambio semántico\n'+arch.read_text(encoding='utf-8-sig'),encoding='utf8')
    return sorted(dest.glob('*.sysml'))

results={}
with tempfile.TemporaryDirectory(prefix='evaluacion-piloto-',dir='.') as tmp:
    tmp=Path(tmp).resolve()
    compiler=subprocess.run([a.javac,'-encoding','UTF-8','-cp',str(jar),'-d',str(tmp),str(HERE/'Inspector.java')],capture_output=True,text=True,encoding='utf8',errors='replace')
    if compiler.returncode: raise RuntimeError(compiler.stderr)
    for case in a.casos:
        files=setup(case,tmp/case)
        cmd=[a.java,'-Xmx2g','-cp',str(tmp)+os.pathsep+str(jar),'Inspector',str(biblioteca),*[str(x) for x in files]]
        start=time.perf_counter(); run=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8',errors='replace'); elapsed=time.perf_counter()-start
        if run.returncode: raise RuntimeError(f'{case}: {run.stderr}')
        matches=[s[7:] for s in run.stdout.splitlines() if s.startswith('RESULT=')]
        if len(matches)!=1: raise RuntimeError(f'{case}: salida no interpretable')
        result=json.loads(matches[0]); test_case(case,result)
        results[case]={'tiempo_segundos':round(elapsed,2),'salida':result}
        print(f'{case}: OK ({elapsed:.2f} s; {len(result["diagnosticos"])} diagnósticos)',flush=True)
if 'base' in results and 'revision_desplazada' in results:
    old=named(results['base']['salida'],'Arquitectura::Dron::motor')[0]
    new=named(results['revision_desplazada']['salida'],'Arquitectura::Dron::motor')[0]
    assert old['posicion']['offset']!=new['posicion']['offset'] and old['cualificado']==new['cualificado']
    print('identidad por posición cambia; tipo y nombre cualificado coinciden',flush=True)
Path(a.salida).write_text(json.dumps({'version':'0.1','casos':results},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
