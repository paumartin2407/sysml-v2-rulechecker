import argparse,json,subprocess,sys,tempfile,time
from pathlib import Path
HERE=Path(__file__).resolve().parent
CASES=('base','error_independiente','vinculo_no_resuelto','dependencia_faltante','dependencia_recuperada','sombra_faltante','sombra_presente','sombra_orden_inverso','sintaxis_independiente')
p=argparse.ArgumentParser(description="Prueba del adaptador piloto con revisiones parciales")
p.add_argument('--adaptador',default=str(HERE.parent/'adaptador'/'analizar.py'));p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True)
p.add_argument('--java',default='java');p.add_argument('--javac',default='javac');p.add_argument('--casos',nargs='+',choices=CASES,default=list(CASES));p.add_argument('--salida',required=True);a=p.parse_args()
adapter=Path(a.adaptador).resolve(strict=True);jar=Path(a.jar).resolve(strict=True);lib=Path(a.biblioteca).resolve(strict=True)
expected={
 'base':({'cumple'},{'cumple','incumple'}),
 'error_independiente':({'cumple'},{'no_evaluable'}),
 'vinculo_no_resuelto':({'cumple','incumple'},{'no_evaluable'}),
 'dependencia_faltante':({'no_evaluable'},{'no_evaluable'}),
 'dependencia_recuperada':({'cumple'},{'cumple'}),
 'sombra_faltante':({'no_evaluable'},{'no_evaluable'}),
 'sombra_presente':({'cumple'},{'cumple','incumple'}),
 'sombra_orden_inverso':({'cumple'},{'cumple','incumple'}),
 'sintaxis_independiente':({'no_evaluable'},{'no_evaluable'})}
reports={}
with tempfile.TemporaryDirectory(prefix='piloto-parcial-',dir='.') as tmp:
 for case in a.casos:
  out=Path(tmp)/(case+'.json');manifest=HERE/'casos'/case/'revision.json'
  cmd=[sys.executable,'-B',str(adapter),'--revision',str(manifest),'--jar',str(jar),'--biblioteca',str(lib),'--java',a.java,'--javac',a.javac,'--salida',str(out)]
  start=time.perf_counter();r=subprocess.run(cmd,text=True,capture_output=True,encoding='utf8',errors='replace');elapsed=time.perf_counter()-start
  if r.returncode:raise RuntimeError(f'{case}: {r.stderr}')
  j=json.loads(out.read_text(encoding='utf8'));by=lambda rule:{x['estado'] for x in j['resultados'] if x['regla']==rule}
  assert (by('E01'),by('T02'))==expected[case],(case,by('E01'),by('T02'),expected[case])
  if case=='error_independiente':
   assert any(d['archivo']=='errores.sysml' and 'TipoDesconocido' in d['mensaje'] for d in j['modelo']['diagnosticos'])
   assert all(x['estado']=='cumple' for x in j['resultados'] if x['regla']=='E01')
  if case in ('dependencia_faltante','sombra_faltante'): assert j['revision']['faltantes']
  if case in ('sombra_presente','sombra_orden_inverso'):
   target=next(x['evidencia']['destino'] for x in j['resultados'] if x['regla']=='E01' and x['evidencia']['rol']=='componente')
   assert target.startswith('arquitectura.sysml#' if case=='sombra_presente' else 'sombra.sysml#'),(case,target)
  if case=='vinculo_no_resuelto':
   assert any('requisitoInexistente' in d['mensaje'] for d in j['modelo']['diagnosticos'])
   affected=[x for x in j['resultados'] if x['regla']=='E01' and x['estado']=='incumple']
   assert len(affected)==1 and any('requisitoInexistente' in d['mensaje'] for d in affected[0]['evidencia']['diagnosticos'])
   assert any(x['regla']=='E01' and x['estado']=='cumple' and x['evidencia']['rol']=='requisito_verificado' for x in j['resultados'])
  states={x['evidencia'].get('nombre_cualificado'):x['estado'] for x in j['resultados'] if x['regla']=='T02'}
  if case=='base':assert states['Requisitos::pendienteVerificacion']=='incumple'
  if case=='dependencia_faltante':assert states['Requisitos::pendienteVerificacion']=='no_evaluable'
  if case=='dependencia_recuperada':assert states['Requisitos::pendienteVerificacion']=='cumple'
  reports[case]={'segundos':round(elapsed,2),'informe':j};print(case, sorted(by('E01')),sorted(by('T02')),flush=True)
Path(a.salida).write_text(json.dumps({'version':1,'casos':reports},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
