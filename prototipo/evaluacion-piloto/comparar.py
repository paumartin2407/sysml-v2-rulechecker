"""Emparejamiento experimental y conservador, no comparación de hallazgos."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

def compare(before, after):
    left, right = defaultdict(list), defaultdict(list)
    for item in before:
        if item.get('tipo') and item.get('nombre_cualificado'):
            left[(item['tipo'],item['nombre_cualificado'])].append(item)
    for item in after:
        if item.get('tipo') and item.get('nombre_cualificado'):
            right[(item['tipo'],item['nombre_cualificado'])].append(item)
    matched=[]; uncertain=[]
    # A colliding declaration may lack a qualified name in the pilot output.
    # Treat named declarations of the same type/simple name conservatively.
    unknown={(x.get('tipo'),x.get('nombre')) for x in before+after
             if x.get('tipo') and x.get('nombre') and not x.get('nombre_cualificado')}
    for key in sorted(left.keys() | right.keys()):
        a,b=left[key],right[key]
        if len(a)==1 and len(b)==1 and (key[0],a[0].get('nombre')) not in unknown and (key[0],b[0].get('nombre')) not in unknown:
            matched.append({'tipo':key[0],'nombre_cualificado':key[1],'anterior':a[0]['id'],'posterior':b[0]['id']})
        else:
            uncertain.append({'tipo':key[0],'nombre_cualificado':key[1],'anteriores':[x['id'] for x in a],'posteriores':[x['id'] for x in b],
                              'motivo':'ausente o nombre no único; no se infiere incorporación, eliminación ni renombre'})
    return {'correspondencias':matched,'indeterminadas':uncertain,
            'sin_nombre_anterior':[x['id'] for x in before if not x.get('nombre_cualificado')],
            'sin_nombre_posterior':[x['id'] for x in after if not x.get('nombre_cualificado')],
            'limites':'Un nombre idéntico no demuestra continuidad de identidad tras eliminar y recrear un elemento; no compara hallazgos.'}

def main():
    p=argparse.ArgumentParser(description='Prueba de correspondencia por tipo y nombre cualificado')
    p.add_argument('anterior');p.add_argument('posterior');p.add_argument('--salida',required=True);args=p.parse_args()
    a=json.loads(Path(args.anterior).read_text(encoding='utf-8-sig'))
    b=json.loads(Path(args.posterior).read_text(encoding='utf-8-sig'))
    result=compare(a['modelo']['elementos'],b['modelo']['elementos'])
    Path(args.salida).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
if __name__=='__main__':main()
