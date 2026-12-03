import argparse,hashlib,json,os,shutil,subprocess,tempfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser(description='Piloto: mismo caso de referencia inexistente que sysml-toolkit')
p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True);p.add_argument('--java',default='java');p.add_argument('--javac',default='javac');p.add_argument('--salida',required=True);a=p.parse_args()
jar=Path(a.jar).resolve(strict=True);lib=Path(a.biblioteca).resolve(strict=True)
def sha(x):return hashlib.sha256(x).hexdigest()
paths=sorted((x for x in lib.rglob('*') if x.is_file() and x.suffix in ('.sysml','.kerml')),key=lambda x:x.relative_to(lib).as_posix())
items=[{'archivo':x.relative_to(lib).as_posix(),'sha256':sha(x.read_bytes())} for x in paths]
if sha(jar.read_bytes())!='b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350' or sha(json.dumps(items,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8'))!='4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f':raise ValueError('Distribución piloto no coincide')
with tempfile.TemporaryDirectory(prefix='piloto-comparacion-',dir='.') as temp:
    temp=Path(temp).resolve(); root=temp/'modelo';shutil.copytree(HERE/'modelo',root)
    verify=root/'verificacion.sysml';s=verify.read_text(encoding='utf-8-sig'); assert s.count('satisfy autonomia by dron;')==1
    verify.write_text(s.replace('satisfy autonomia by dron;','satisfy autonomia by dronInexistente;'),encoding='utf8')
    inspector=HERE.parent/'evaluacion-piloto'/'Inspector.java'
    c=subprocess.run([a.javac,'-encoding','UTF-8','-cp',str(jar),'-d',str(temp),str(inspector)],text=True,capture_output=True,encoding='utf8',errors='replace')
    if c.returncode:raise RuntimeError(c.stderr)
    files=sorted(root.glob('*.sysml'))
    r=subprocess.run([a.java,'-Xmx2g','-cp',str(temp)+os.pathsep+str(jar),'Inspector',str(lib),*[str(f) for f in files]],text=True,capture_output=True,encoding='utf8',errors='replace')
    if r.returncode:raise RuntimeError(r.stderr)
    lines=[line[7:] for line in r.stdout.splitlines() if line.startswith('RESULT=')]
    if len(lines)!=1:raise ValueError('Salida del piloto no interpretable')
    report=json.loads(lines[0]); assert any(d['linea']==4 and d['columna']==26 and 'dronInexistente' in d['mensaje'] for d in report['diagnosticos'])
    Path(a.salida).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Referencia inexistente: diagnóstico del piloto observado en verificacion.sysml:4:26')
