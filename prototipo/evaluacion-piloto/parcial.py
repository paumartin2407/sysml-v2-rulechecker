import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser(description='Comparar la evaluación actual con y sin error independiente')
p.add_argument('--adaptador',default=str(HERE.parent/'adaptador'/'analizar.py'))
p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True);p.add_argument('--java',default='java');p.add_argument('--javac',default='javac');p.add_argument('--salida',required=True)
a=p.parse_args()
jar=Path(a.jar).resolve(strict=True);lib=Path(a.biblioteca).resolve(strict=True);adapter=Path(a.adaptador).resolve(strict=True)
reports={}
with tempfile.TemporaryDirectory(prefix='parcial-',dir='.') as temp:
    root=Path(temp).resolve()
    for case in ['sin_error','error_independiente','desplazada']:
        folder=root/case;shutil.copytree(HERE/'modelo',folder)
        files=sorted(x.name for x in folder.glob('*.sysml'))
        if case=='desplazada':
            arch=folder/'arquitectura.sysml'; arch.write_text('// Desplazamiento sin cambio semántico\n'+arch.read_text(encoding='utf-8-sig'),encoding='utf8')
        if case=='error_independiente':
            (folder/'errores.sysml').write_text('package Errores { part roto : TipoDesconocido; }\n',encoding='utf8');files.append('errores.sysml')
        manifest={'archivos':files,'ambito_completo':True,'politica_t02':['Requisitos::autonomia','Requisitos::pendienteVerificacion']}
        (folder/'revision.json').write_text(json.dumps(manifest,ensure_ascii=False),encoding='utf8')
        out=folder/'informe.json';cmd=[sys.executable,str(adapter),'--revision',str(folder/'revision.json'),'--jar',str(jar),'--biblioteca',str(lib),'--java',a.java,'--javac',a.javac,'--salida',str(out)]
        start=time.perf_counter();run=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8',errors='replace');duration=time.perf_counter()-start
        if run.returncode:raise RuntimeError(run.stderr)
        result=json.loads(out.read_text(encoding='utf8'));reports[case]={'segundos':round(duration,2),'informe':result}
        states={r['evidencia'].get('nombre_cualificado'):r['estado'] for r in result['resultados'] if r['regla']=='T02'}
        expected={'Requisitos::autonomia':'cumple','Requisitos::pendienteVerificacion':'incumple'} if case!='error_independiente' else {'Requisitos::autonomia':'no_evaluable','Requisitos::pendienteVerificacion':'no_evaluable'}
        assert states==expected,(case,states)
        print(case,states,flush=True)
import comparar
before=reports['sin_error']['informe']['modelo']['elementos']
after=reports['desplazada']['informe']['modelo']['elementos']
comparacion=comparar.compare(before,after)
motor=[x for x in comparacion['correspondencias'] if x['nombre_cualificado']=='Arquitectura::Dron::motor']
assert len(motor)==1 and motor[0]['anterior']!=motor[0]['posterior'], motor
reports['comparacion']=comparacion
print('desplazamiento: ID cambió; correspondencia única por tipo y nombre',flush=True)
Path(a.salida).write_text(json.dumps(reports,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
