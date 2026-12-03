"""Ejecuta el certificado real con EMF sobre los controles y el dron anterior."""
import argparse,hashlib,importlib.util,json,os,subprocess,tempfile
from pathlib import Path
from certificar import certificar,evaluar

HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True);p.add_argument('--adaptador',required=True)
p.add_argument('--anteriores',required=True);p.add_argument('--java',default='java');p.add_argument('--javac',default='javac')
p.add_argument('--salida',required=True);p.add_argument('--casos',nargs='+')
a=p.parse_args()
spec=importlib.util.spec_from_file_location('adapter',a.adaptador)
adapter=importlib.util.module_from_spec(spec);spec.loader.exec_module(adapter)
jar_hash,lib_hash=adapter.verify_distribution(Path(a.jar),Path(a.biblioteca))
extractor_hash=hashlib.sha256((HERE/'ExtractScope.java').read_bytes()).hexdigest()
folders=list((HERE/'casos').iterdir())+list(Path(a.anteriores).iterdir())
reports={}
with tempfile.TemporaryDirectory(prefix='scope-run-',dir=HERE) as tmp:
    cmd=[a.javac,'-encoding','UTF-8','-cp',a.jar,'-d',tmp,str(HERE/'ExtractScope.java')]
    build=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8')
    if build.returncode:raise RuntimeError(build.stderr)
    for folder in sorted(folders):
        if not folder.is_dir() or not (folder/'revision.json').is_file():continue
        if a.casos and folder.name not in a.casos:continue
        manifest=folder/'revision.json';policy=json.loads(manifest.read_text(encoding='utf8'))
        files=[f for f in policy['archivos'] if (folder/f).is_file()]
        cmd=[a.java,'-Xmx2g','-cp',tmp+os.pathsep+a.jar,'ExtractScope',a.biblioteca,str(folder),*files]
        run=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8',errors='replace')
        if run.returncode:raise RuntimeError(folder.name+': '+run.stderr)
        output=[x.removeprefix('ADAPTER_JSON=') for x in run.stdout.splitlines() if x.startswith('ADAPTER_JSON=')]
        if len(output)!=1:raise RuntimeError(folder.name+': salida no interpretable')
        model=json.loads(output[0]);certificate=certificar(manifest,model,jar_sha256=jar_hash,library_sha256=lib_hash,extractor_sha256=extractor_hash)
        results=evaluar(certificate,policy['politica_t02'])
        public={k:v for k,v in certificate.items() if not k.startswith('_')}
        reports[folder.name]={'modelo':model,'certificado':public,'resultados':results}
        print(folder.name,certificate['bloqueos'],[(x['regla'],x['estado']) for x in results],flush=True)
Path(a.salida).write_text(json.dumps({'esquema':1,'casos':reports},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
