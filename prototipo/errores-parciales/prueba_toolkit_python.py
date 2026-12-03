"""Ensayo de la API Python de sysml-toolkit 0.11.3; no es un motor de reglas."""
import argparse,hashlib,importlib.metadata,json,os,platform,sys,tempfile,time
from pathlib import Path
import sysmlv2

HERE=Path(__file__).resolve().parent
CASES=('base','error_independiente','vinculo_no_resuelto','dependencia_faltante','dependencia_recuperada','sombra_faltante','sombra_presente','sombra_orden_inverso','sintaxis_independiente')
p=argparse.ArgumentParser(description='Prueba de la interfaz Python y diagnósticos parciales')
p.add_argument('--biblioteca',required=True);p.add_argument('--salida',required=True);p.add_argument('--casos',nargs='+',choices=CASES,default=list(CASES));p.add_argument('--cache',required=True)
a=p.parse_args();lib=Path(a.biblioteca).resolve(strict=True);cache=Path(a.cache).resolve();cache.mkdir(parents=True,exist_ok=True)
os.environ['SYSMLV2_CACHE_DIR']=str(cache);os.environ.pop('SYSMLV2_MODEL_DIR',None);os.environ.pop('SYSMLV2_LIB_DIR',None)
def sha(data):return hashlib.sha256(data).hexdigest()
paths=sorted((x for x in lib.rglob('*') if x.is_file() and x.suffix in ('.sysml','.kerml')),key=lambda x:x.relative_to(lib).as_posix())
entries=[{'archivo':x.relative_to(lib).as_posix(),'sha256':sha(x.read_bytes())} for x in paths]
lib_hash=sha(json.dumps(entries,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8'))
if lib_hash!='4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f':raise ValueError('Biblioteca distinta de la fijada para el piloto')
version=importlib.metadata.version('sysmlv2')
if version!='0.11.3':raise ValueError('Se requiere sysmlv2 Python 0.11.3; se ha encontrado '+version)

def obj(session,item):
 if item is None:return None
 if isinstance(item,list):return [obj(session,x) for x in item]
 if isinstance(item,(str,bool,int,float)):return item
 if hasattr(item,'spelling'):return {'externa':getattr(item,'id',None),'texto_no_resuelto':getattr(item,'spelling',None)}
 try:return {'tipo':session.metaclass(item),'nombre':session.name(item),'cualificado':session.qualified_name(item),'id':session.element_id(item)}
 except Exception as e:return {'error':type(e).__name__+': '+str(e)}
def derived(session,element,key):
 try:return obj(session,session.derived(element,key))
 except (KeyError,NotImplementedError) as e:return {'no_disponible':type(e).__name__+': '+str(e)}
def case_run(name):
 folder=HERE/'casos'/name; manifest=json.loads((folder/'revision.json').read_text(encoding='utf8'));source=[];missing=[]
 for filename in sorted(manifest['archivos']):
  path=folder/filename
  if path.is_file():source.append((filename,path.read_text(encoding='utf-8-sig')))
  else:missing.append(filename)
 start=time.perf_counter();issues=sysmlv2.check(source,lib=str(lib))
 findings=[{'archivo':x.unit,'linea':x.line,'columna':x.col,'severidad':x.severity,'fase':x.stage,'codigo':x.rule,'mensaje':x.message} for x in issues]
 error_sesion=None; excluidos=[]
 try:
  s=sysmlv2.Session.from_sources(source);s.load_library(str(lib))
 except sysmlv2.Error as exc:
  error_sesion=type(exc).__name__+': '+str(exc)
  # Retry only the syntax-clean units as an explicitly incomplete experiment.
  excluidos=sorted({d['archivo'] for d in findings if d['fase']=='parse'})
  if not excluidos:raise
  remaining=[(n,t) for n,t in source if n not in excluidos]
  s=sysmlv2.Session.from_sources(remaining);s.load_library(str(lib))
 units=s.units();unit_map={i:(n,t) for i,n,t in units}
 names=['Requisitos::autonomia','Requisitos::controlSeguro','Requisitos::pendienteVerificacion','Arquitectura::dron','Arquitectura::Dron::motor','TiposDron::Motor','Validacion::pruebaAutonomia','Validacion::pruebaControl']
 elements=[];sites=[]
 for name in names:
  h=s.resolve(name)
  if h is None:elements.append({'busqueda':name,'resultado':None});continue
  entry={'busqueda':name,'resultado':obj(s,h),'tipos':[obj(s,x) for x in s.typings(h)]}
  elements.append(entry)
  for ref in s.references(h):
   unit,kind,span=ref.unit,ref.kind,ref.span; filename,text=unit_map.get(unit,(None,'')); raw=text.encode('utf8'); spelling=raw[span[0]:span[1]].decode('utf8',errors='replace')
   sites.append({'destino':name,'archivo':filename,'tipo_referencia':kind,'rango_bytes':list(span),'texto':spelling})
 graph=json.loads(s.to_full_json());byid={e['@id']:e for e in graph}
 unresolved_export=[]
 def scan(value,owner,path):
  if isinstance(value,dict):
   if '@ref' in value: unresolved_export.append({'elemento':owner.get('@id'),'tipo':owner.get('@type'),'propiedad':path,'texto':value['@ref']})
   for key,child in value.items():scan(child,owner,path+'.'+key if path else key)
  elif isinstance(value,list):
   for i,child in enumerate(value):scan(child,owner,path+'['+str(i)+']')
 for element in graph:scan(element,element,'')
 links=[]
 for e in graph:
  if e.get('@type')!='RequirementVerificationMembership':continue
  target=byid.get((e.get('verifiedRequirement') or {}).get('@id'),{})
  source_ids=e.get('source') or [];objective=byid.get((source_ids[0] if source_ids else {}).get('@id'),{})
  owner=byid.get((objective.get('owner') or {}).get('@id'),{})
  links.append({'id_relacion':e.get('@id'),'requisito':target.get('declaredName'),'caso':owner.get('declaredName'),'id_requisito':target.get('@id'),'id_caso':owner.get('@id')})
 direct=[]
 for kind,keys in [('SatisfyRequirementUsage',['satisfiedRequirement','satisfyingFeature']),('RequirementVerificationMembership',['verifiedRequirement'])]:
  for h in s.elements_of_metaclass(kind):
   if not s.is_library_element(h):direct.append({'id':s.element_id(h),'tipo':kind,'propiedades':{key:derived(s,h,key) for key in keys}})
 # Cross-referencing the unresolved spelling with a unique finding is only a candidate,
 # not a proof: the API does not attach this diagnostic to the originating element.
 candidates=[]
 for item in direct:
  for role,value in item['propiedades'].items():
   spelling=value.get('texto_no_resuelto') if isinstance(value,dict) else None
   if not spelling:continue
   hits=[d for d in findings if ('`'+spelling+'`') in d['mensaje']]
   if len(hits)==1:
    associated=next((x for x in links if x['id_relacion']==item['id']),None)
    candidates.append({'id_relacion':item['id'],'tipo':item['tipo'],'rol':role,'texto':spelling,'caso':associated['caso'] if associated else None,'diagnostico':hits[0],'metodo':'texto_no_resuelto_y_diagnostico_unico','garantia':'candidata_no_demostrada'})
 return {'archivos_declarados':manifest['archivos'],'archivos_ausentes':missing,'archivos_excluidos_sesion':excluidos,'error_sesion':error_sesion,'archivos_en_sesion':[n for _,n,_ in units],
         'diagnosticos':findings,'referencias_no_resueltas':s.unresolved_count(),'referencias_en_exportacion':unresolved_export,'elementos':elements,'referencias_resueltas':sites,'vinculos_verificacion':links,'propiedades_api_directa':direct,'atribuciones_candidatas':candidates,'segundos':round(time.perf_counter()-start,3)}

reports={}
for name in a.casos:
 r=case_run(name);reports[name]=r
 print(name,'diagnósticos',len(r['diagnosticos']),'no resueltas',r['referencias_no_resueltas'],'ausentes',r['archivos_ausentes'],flush=True)
 if name=='base':
  assert not r['diagnosticos'];assert any(x['requisito']=='autonomia' and x['caso']=='pruebaAutonomia' for x in r['vinculos_verificacion'])
  assert any(x['busqueda']=='Arquitectura::Dron::motor' and x['resultado'] is not None and any(t['cualificado']=='TiposDron::Motor' for t in x['tipos']) for x in r['elementos'])
 if name=='error_independiente':
  assert any(x['archivo']=='errores.sysml' and 'TipoDesconocido' in x['mensaje'] for x in r['diagnosticos'])
  assert any(x['requisito']=='autonomia' and x['caso']=='pruebaAutonomia' for x in r['vinculos_verificacion'])
 if name=='vinculo_no_resuelto':assert any('requisitoInexistente' in x['mensaje'] for x in r['diagnosticos']) and any(x['texto']=='requisitoInexistente' and x['caso']=='pruebaAutonomia' for x in r['atribuciones_candidatas']) and any(x['requisito']=='controlSeguro' and x['caso']=='pruebaControl' for x in r['vinculos_verificacion'])
 if name=='dependencia_faltante':assert r['archivos_ausentes']==['verificacion-extra.sysml'] and not any(x['requisito']=='pendienteVerificacion' for x in r['vinculos_verificacion'])
 if name=='dependencia_recuperada':assert not r['archivos_ausentes'] and any(x['requisito']=='pendienteVerificacion' and x['caso']=='pruebaPendiente' for x in r['vinculos_verificacion'])
 if name=='sombra_faltante':assert r['archivos_ausentes']==['sombra.sysml'] and any('Sombra' in x['mensaje'] for x in r['diagnosticos'])
 if name in ('sombra_presente','sombra_orden_inverso'):assert any('ambiguous reference `dron`' in x['mensaje'] for x in r['diagnosticos'])
 if name=='sintaxis_independiente':assert any(x['archivo']=='errores.sysml' and x['fase']=='parse' for x in r['diagnosticos']) and r.get('error_sesion') and r['archivos_excluidos_sesion']==['errores.sysml'] and any(x['requisito']=='autonomia' and x['caso']=='pruebaAutonomia' for x in r['vinculos_verificacion'])
comparaciones={}
if 'base' in reports and 'error_independiente' in reports:
 def links(r):return sorted((x['caso'],x['requisito']) for x in r['vinculos_verificacion'] if x['caso'] and x['requisito'])
 def refs(r):return sorted((x['destino'],x['archivo'],x['tipo_referencia'],x['texto']) for x in r['referencias_resueltas'])
 same_links=links(reports['base'])==links(reports['error_independiente'])
 same_refs=refs(reports['base'])==refs(reports['error_independiente'])
 assert same_links and same_refs
 comparaciones['error_independiente']={'vinculos_iguales':same_links,'referencias_resueltas_iguales':same_refs,'alcance':'observacion_de_estos_modelos_no_prueba_independencia_general'}
if 'sombra_faltante' in reports and 'sombra_presente' in reports:
 def sat(r):return next(x for x in r['propiedades_api_directa'] if x['tipo']=='SatisfyRequirementUsage')['propiedades']['satisfyingFeature']
 before=sat(reports['sombra_faltante']);after=sat(reports['sombra_presente'])
 assert before.get('cualificado')=='Arquitectura::dron' and after.get('texto_no_resuelto')=='dron'
 comparaciones['sombra']={'antes':before,'despues':after,'alcance':'sin_juicio_sobre_conformidad_normativa'}
dist=importlib.metadata.distribution('sysmlv2')
native=[Path(dist.locate_file(f)) for f in (dist.files or []) if str(f).endswith(('.so','.pyd'))]
native_hash=sha(native[0].read_bytes()) if len(native)==1 else None
Path(a.salida).write_text(json.dumps({'paquete':'sysmlv2','version':version,'python':sys.version.split()[0],'plataforma':platform.platform(),'modulo_nativo_sha256':native_hash,'biblioteca_sha256':lib_hash,'comparaciones':comparaciones,'casos':reports},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
