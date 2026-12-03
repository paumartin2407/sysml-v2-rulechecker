import argparse, hashlib, json, os, shutil, subprocess, tempfile, time
from pathlib import Path

HERE=Path(__file__).resolve().parent
VERSION_HASH='8a0ef194021c2a2c28e068d10d9beb8fb94eb7cc134b0e676b79229c37dd b2a9'.replace(' ','')
LIB_HASH='4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f'
MODEL_HASHES={'arquitectura.sysml':'6ea22413cb53ad2adb9dbcf3a508b56862af4be28027e266f45e6c379297a825','requisitos.sysml':'ba41cca09a680ddbd7e7f9d5b57e35161ac3c4c64aad61941ed659359afcc921','tipos.sysml':'15dc2a7047c362157075485c76a77299472d88244354438a463b8a05ced133b1','verificacion.sysml':'ef9836606059415a07ba6b76e664b587b2e606a7ac8c4d8579704835b0aa7823'}
CASES=('base','referencia_invalida','tipo_invalido','conexion_incompleta','conexion_categoria','duplicado','homonimos','error_independiente','dependencia_ausente','revision_desplazada')
p=argparse.ArgumentParser(description='Repetir casos del piloto con sysml-toolkit v0.11.3')
p.add_argument('--toolkit',required=True);p.add_argument('--biblioteca',required=True);p.add_argument('--salida',required=True);p.add_argument('--casos',nargs='+',choices=CASES,default=list(CASES))
a=p.parse_args()
exe=Path(a.toolkit).resolve(strict=True);lib=Path(a.biblioteca).resolve(strict=True)
def sha(data):return hashlib.sha256(data).hexdigest()
paths=sorted((x for x in lib.rglob('*') if x.is_file() and x.suffix in ('.sysml','.kerml')),key=lambda x:x.relative_to(lib).as_posix())
entries=[{'archivo':x.relative_to(lib).as_posix(),'sha256':sha(x.read_bytes())} for x in paths]
if sha(exe.read_bytes())!=VERSION_HASH or sha(json.dumps(entries,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8'))!=LIB_HASH: raise ValueError('El ejecutable o la biblioteca no corresponden a las versiones fijadas')
if any(sha((HERE/'modelo'/name).read_text(encoding='utf-8-sig').encode('utf8')) != expected for name,expected in MODEL_HASHES.items()): raise ValueError('Los modelos no coinciden con las entradas fijadas para la comparación')
env=os.environ.copy();env['SYSMLV2_LIB_CACHE']='off';env.pop('SYSMLV2_MODEL_DIR',None);env.pop('SYSMLV2_LIB_DIR',None)
def replace(path,old,new):
    s=path.read_text(encoding='utf-8-sig')
    if s.count(old)!=1:raise ValueError('La variante no coincide con la entrada: '+str(path))
    path.write_text(s.replace(old,new),encoding='utf8')
def setup(case,folder):
    shutil.copytree(HERE/'modelo',folder);arch=folder/'arquitectura.sysml'; verify=folder/'verificacion.sysml'
    if case=='referencia_invalida':replace(verify,'satisfy autonomia by dron;','satisfy autonomia by dronInexistente;')
    if case=='tipo_invalido':replace(arch,'part motor : Motor;','part motor : MotorInexistente;')
    if case=='conexion_incompleta':replace(arch,'connection enlace connect control to motor;','connection enlace connect control to ;')
    if case=='conexion_categoria':replace(arch,'connection enlace connect control to motor;','connection enlace connect control to masa;')
    if case=='duplicado':replace(arch,'part motor : Motor;','part motor : Motor;\n        part motor : Motor;')
    if case=='homonimos':replace(arch,'    part dron : Dron;','    part def Alternativo { part motor; }\n    part dron : Dron;')
    if case=='error_independiente':(folder/'errores.sysml').write_text('package Errores { part roto : TipoDesconocido; }\n',encoding='utf8')
    if case=='dependencia_ausente':(folder/'tipos.sysml').unlink()
    if case=='revision_desplazada':arch.write_text('// Desplazamiento sin cambio semántico\n'+arch.read_text(encoding='utf-8-sig'),encoding='utf8')
    return sorted(folder.glob('*.sysml'))
def run(args,cwd):
    t=time.perf_counter();r=subprocess.run([str(exe),*map(str,args)],cwd=cwd,env=env,capture_output=True,text=True,encoding='utf8',errors='replace');return r,round(time.perf_counter()-t,3)
results={}
with tempfile.TemporaryDirectory(prefix='toolkit-',dir='.') as tmp:
    tmp=Path(tmp).resolve()
    for case in a.casos:
        folder=tmp/case;files=setup(case,folder);names=[p.name for p in files]
        r,elapsed=run(['check','--format','json','--lib',str(lib),*names],folder)
        try: findings=json.loads(r.stdout)
        except ValueError:raise RuntimeError(f'{case}: salida no interpretable; exit={r.returncode}, stderr={r.stderr}')
        result={'archivos':names,'check':{'codigo_salida':r.returncode,'segundos':elapsed,'datos':findings,'stderr':r.stderr.strip()}}
        if case in ('base','conexion_categoria','revision_desplazada','conexion_incompleta','dependencia_ausente','referencia_invalida','tipo_invalido','duplicado','error_independiente'):
            c,seconds=run(['convert','--to','full-json','--lib',str(lib),*names],folder)
            result['conversion']={'codigo_salida':c.returncode,'segundos':seconds,'stderr':c.stderr.strip()}
            if c.returncode==0:
                try:result['conversion']['elementos']=json.loads(c.stdout)
                except ValueError:raise RuntimeError(f'{case}: JSON de conversión inválido')
        if case=='conexion_incompleta':
            parsed,seconds=run(['parse','arquitectura.sysml','--ast'],folder)
            result['parse_ast']={'codigo_salida':parsed.returncode,'segundos':seconds,'stdout':parsed.stdout,'stderr':parsed.stderr}
        if case=='base':
            d,seconds=run(['describe','--lib',str(lib),*names,'Arquitectura::Dron::motor'],folder)
            result['describe']={'codigo_salida':d.returncode,'segundos':seconds,'stdout':d.stdout.strip(),'stderr':d.stderr.strip()}
        if case=='referencia_invalida':
            strict,seconds=run(['check','--strict','--format','json','--lib',str(lib),*names],folder)
            result['check_estricto']={'codigo_salida':strict.returncode,'segundos':seconds,'datos':json.loads(strict.stdout)}
        results[case]=result
        print(f"{case}: salida={r.returncode}, errores={findings['summary']['errors']}, avisos={findings['summary']['warnings']} ({elapsed}s)",flush=True)
    # Regressions characterize this pinned build; warnings are findings even when exit code is zero.
    for key, needle in [('referencia_invalida','dronInexistente'),('tipo_invalido','MotorInexistente'),('error_independiente','TipoDesconocido'),('dependencia_ausente','TiposDron')]:
        if key in results: assert any(needle in f['message'] for f in results[key]['check']['datos']['findings']), (key,'diagnóstico ausente')
    if 'referencia_invalida' in results:
        case=results['referencia_invalida']; assert case['check']['codigo_salida']==0 and case['check_estricto']['codigo_salida']!=0
        graph=case['conversion']['elementos']; ids={x['@id'] for x in graph}; sat=next(x for x in graph if x.get('@type')=='SatisfyRequirementUsage')
        assert sat['satisfyingFeature']['@id'] not in ids
    if 'error_independiente' in results:
        graph=results['error_independiente']['conversion']['elementos']; lookup={x['@id']:x for x in graph}
        assert any(lookup.get((x.get('verifiedRequirement') or {}).get('@id'),{}).get('declaredName')=='autonomia' for x in graph if x.get('@type')=='RequirementVerificationMembership')
    if 'conexion_incompleta' in results:
        c=results['conexion_incompleta']; assert c['check']['datos']['summary']['errors']>0 and c['conversion']['codigo_salida']!=0 and 'SourceUnit' in c['parse_ast']['stdout']
    if 'conexion_categoria' in results:
        graph=results['conexion_categoria']['conversion']['elementos'];lookup={x['@id']:x for x in graph}
        connection=next(x for x in graph if x.get('@type')=='ConnectionUsage' and x.get('declaredName')=='enlace')
        assert lookup[connection['target'][0]['@id']]['@type']=='AttributeUsage' and lookup[connection['target'][0]['@id']]['declaredName']=='masa'
    if 'tipo_invalido' in results:
        graph=results['tipo_invalido']['conversion']['elementos'];ids={x['@id'] for x in graph}
        motor=next(x for x in graph if x.get('@type')=='PartUsage' and x.get('declaredName')=='motor');assert motor['type'][0]['@id'] not in ids
    if 'duplicado' in results: assert results['duplicado']['check']['datos']['summary']['errors']>0 and sum(x.get('@type')=='PartUsage' and x.get('declaredName')=='motor' for x in results['duplicado']['conversion']['elementos'])==2
    if 'homonimos' in results: assert results['homonimos']['check']['datos']['summary']['errors']==0
    if 'dependencia_ausente' in results:
        graph=results['dependencia_ausente']['conversion']['elementos']; ids={x['@id'] for x in graph}
        motor=next(x for x in graph if x.get('@type')=='PartUsage' and x.get('declaredName')=='motor')
        assert motor['type'][0]['@id'] not in ids, 'La referencia incompleta no debe considerarse resuelta solo por tener un ID'
    if 'base' in results and 'revision_desplazada' in results:
        b=results['base']['conversion']['elementos']; d=results['revision_desplazada']['conversion']['elementos']
        find_motor=lambda graph:next(x for x in graph if x.get('@type')=='PartUsage' and x.get('declaredName')=='motor')
        assert find_motor(b)['@id']==find_motor(d)['@id']
    # Verify output structure without assuming that all known defects are detected.
    if 'base' in results:
        base=results['base'];assert base['check']['datos']['summary']['errors']==0
        graph=base['conversion']['elementos'];lookup={x['@id']:x for x in graph}
        find=lambda kind,name:next(x for x in graph if x.get('@type')==kind and x.get('declaredName')==name)
        motor=find('PartUsage','motor');assert lookup[motor['type'][0]['@id']]['declaredName']=='Motor'
        masa=find('AttributeUsage','masa');assert lookup[masa['owner']['@id']]['declaredName']=='Dron'
        connection=find('ConnectionUsage','enlace'); assert lookup[connection['source'][0]['@id']]['declaredName']=='control';assert lookup[connection['target'][0]['@id']]['declaredName']=='motor'
        sat=find('SatisfyRequirementUsage',None);assert lookup[sat['satisfiedRequirement']['@id']]['declaredName']=='autonomia';assert lookup[sat['satisfyingFeature']['@id']]['declaredName']=='dron'
        verifies=[x for x in graph if x.get('@type')=='RequirementVerificationMembership'];assert any(lookup[x['verifiedRequirement']['@id']]['declaredName']=='autonomia' and lookup[lookup[x['source'][0]['@id']]['owner']['@id']]['declaredName']=='pruebaAutonomia' for x in verifies if x.get('verifiedRequirement'))
        assert base['describe']['codigo_salida']==0 and 'tiposdron::motor' in base['describe']['stdout'].lower()
Path(a.salida).write_text(json.dumps({'version':'0.1','toolkit':'0.11.3','ejecutable_sha256':VERSION_HASH,'biblioteca_sha256':LIB_HASH,'modelos_texto_normalizado_sha256':MODEL_HASHES,'cache':'desactivada','casos':results},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
