"""Ejecuta el extractor EMF ampliado; no interpreta todavía su salida."""
import argparse,json,subprocess,tempfile,os
from pathlib import Path
HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--revision',required=True);p.add_argument('--jar',required=True);p.add_argument('--biblioteca',required=True)
p.add_argument('--java',default='java');p.add_argument('--javac',default='javac');p.add_argument('--salida',required=True)
a=p.parse_args()
folder=Path(a.revision).resolve().parent
manifest=json.loads(Path(a.revision).read_text(encoding='utf8'))
files=[f for f in manifest['archivos'] if (folder/f).is_file()]
with tempfile.TemporaryDirectory(prefix='scope-extract-',dir=HERE) as tmp:
 cmd=[a.javac,'-encoding','UTF-8','-cp',a.jar,'-d',tmp,str(HERE/'ExtractScope.java')]
 r=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8')
 if r.returncode:raise RuntimeError(r.stderr)
 cmd=[a.java,'-Xmx2g','-cp',tmp+os.pathsep+a.jar,'ExtractScope',a.biblioteca,str(folder),*files]
 r=subprocess.run(cmd,capture_output=True,text=True,encoding='utf8')
 if r.returncode:raise RuntimeError(r.stderr)
 rows=[line.removeprefix('ADAPTER_JSON=') for line in r.stdout.splitlines() if line.startswith('ADAPTER_JSON=')]
 if len(rows)!=1:raise RuntimeError('Falta salida JSON')
 model=json.loads(rows[0])
Path(a.salida).write_text(json.dumps(model,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
