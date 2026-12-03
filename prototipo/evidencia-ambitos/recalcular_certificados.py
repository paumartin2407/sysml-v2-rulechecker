"""Recalcula decisiones desde la extracción EMF guardada sin ejecutar Java."""
import argparse,json
from pathlib import Path
from certificar import certificar,evaluar

HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--anteriores',type=Path,default=HERE.parent/'errores-parciales'/'casos')
a=p.parse_args()
file=HERE/'resultados-certificados.json'
report=json.loads(file.read_text(encoding='utf8'))
for case,row in report['casos'].items():
    manifest=HERE/'casos'/case/'revision.json'
    if not manifest.is_file():manifest=a.anteriores/case/'revision.json'
    if not manifest.is_file():raise FileNotFoundError(manifest)
    hashes=row['certificado']['procedencia']
    certificate=certificar(manifest,row['modelo'],jar_sha256=hashes['jar_sha256'],
                           library_sha256=hashes['biblioteca_sha256'],extractor_sha256=hashes['extractor_sha256'])
    if certificate['bloqueos'] and 'extraccion_no_corresponde_revision' in certificate['bloqueos']:
        raise ValueError(case+': la extracción corresponde a otros archivos')
    row['certificado']={k:v for k,v in certificate.items() if not k.startswith('_')}
    policy=json.loads(manifest.read_text(encoding='utf8'))['politica_t02']
    row['resultados']=evaluar(certificate,policy)
file.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(len(report['casos']),'certificados recalculados desde la extracción guardada')
