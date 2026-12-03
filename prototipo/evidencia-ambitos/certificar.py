"""Certificación restringida de ámbitos a partir de EMF/Xtext y archivos fijados.

Solo admite un paquete raíz por archivo e importaciones de paquetes simples,
no recursivas. Cualquier estructura fuera de ese subconjunto cierra la puerta.
"""
import hashlib
import json
import re
from collections import defaultdict, deque
from pathlib import Path


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inside(outer, inner):
    a, b = (outer or {}).get('desplazamiento'), (outer or {}).get('longitud')
    x = (inner or {}).get('desplazamiento')
    return isinstance(a, int) and isinstance(b, int) and isinstance(x, int) and a <= x < a + b


def qualified_spelling(ref):
    """Reconoce solo tres formas simples y confirma después con el destino EMF."""
    text = ref.get('texto_fuente') or ''
    name = r'([A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)+)'
    patterns = {'componente': r'\bby\s+' + name + r'\s*;',
                'requisito': r'\bsatisfy\s+' + name + r'\s+by\b',
                'requisito_verificado': r'\bverify\s+' + name + r'\s*;'}
    match = re.search(patterns.get(ref['rol'],r'(?!)'), text)
    return match.group(1) if match else None


def certificar(manifest_path, model, *, jar_sha256, library_sha256, extractor_sha256):
    manifest_path = Path(manifest_path).resolve()
    root = manifest_path.parent
    config = json.loads(manifest_path.read_text(encoding='utf8'))
    files = sorted(config['archivos'])
    if len(files)!=len(set(files)) or not files:
        raise ValueError('Lista de archivos vacía o duplicada')
    for file in files:
        path=Path(file)
        if path.is_absolute() or path.suffix!='.sysml' or '..' in path.parts or not (root/path).resolve().is_relative_to(root):
            raise ValueError('Archivo fuera de la revisión: '+file)
    declared = set(files)
    missing = [f for f in files if not (root / f).is_file()]
    entries = [{'archivo': f, 'sha256': digest((root / f).read_bytes()) if f not in missing else None} for f in files]
    revision = digest(json.dumps(entries, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode())
    blockers = []
    extracted_files=model.get('archivos_fuente')
    if (not isinstance(extracted_files,list) or
        sorted(extracted_files,key=lambda x:x['archivo']) != [x for x in entries if x['sha256'] is not None]):
        blockers.append('extraccion_no_corresponde_revision')
    if not config['ambito_completo']: blockers.append('revision_no_declarada_completa')
    if missing: blockers.append('archivos_ausentes')
    if model.get('bibliotecas_cargadas') != 94: blockers.append('biblioteca_incompleta')
    packages = [s for s in model['ambitos'] if s['tipo'] == 'Package' and not s['dueno']]
    by_name = {}
    by_file = defaultdict(list)
    for package in packages:
        by_file[package['archivo']].append(package)
        if package['nombre'] in by_name: blockers.append('paquete_raiz_duplicado:' + str(package['nombre']))
        by_name[package['nombre']] = package
    for file in files:
        if file not in missing and len(by_file[file]) != 1: blockers.append('estructura_raiz_no_admitida:' + file)
    for s in model['ambitos']:
        if s['tipo'] == 'Package' and s['dueno']: blockers.append('paquete_anidado_no_admitido')
    imports = defaultdict(list)
    for imp in model['importaciones']:
        if (imp['tipo'] != 'NamespaceImport' or imp['dueno'] not in by_name or
            imp['recursiva'] or imp['importar_todo'] or imp['visibilidad'] not in ('private', 'public')):
            blockers.append('importacion_fuera_del_subconjunto:' + imp['archivo'])
        elif imp['destino'] is None:
            blockers.append('importacion_no_resuelta:' + imp['archivo'])
        elif imp['destino'] not in by_name:
            # Solo una biblioteca verificada puede quedar fuera de los archivos de la revisión.
            if (imp['destino_archivo'] is not None and not str(imp['destino_archivo']).startswith('..')) or imp['destino'] not in ('ScalarValues',):
                blockers.append('dependencia_no_declarada:' + str(imp['destino']))
        imports[imp['dueno']].append(imp)
    members = defaultdict(list)
    membership_keys = set()
    for member in model['miembros']:
        if member['dueno'] in by_name:
            key=(member['dueno'],member['nombre'],member['tipo'])
            if key in membership_keys:blockers.append('miembro_duplicado:' + member['dueno'] + '::' + member['nombre'])
            membership_keys.add(key)
            members[member['dueno']].append(member)
        elif member['tipo'] == 'Package' and member['dueno'] is None:
            pass
        elif member['dueno'] is None:
            blockers.append('elemento_raiz_fuera_del_subconjunto:' + member['archivo'])
        elif member['dueno'] and '::' not in member['dueno']:
            blockers.append('miembro_con_ambito_desconocido:' + str(member['dueno']))
    diagnostics = []
    for number, d in enumerate(model['diagnosticos']):
        owners = [s['nombre'] for s in packages if s['archivo'] == d['archivo'] and inside(s['posicion'], d['posicion'])]
        relation_ids = [r['id'] for r in model['relaciones'] if r['archivo'] == d['archivo'] and inside(r['posicion'], d['posicion'])]
        diagnostics.append({'id': number, 'ambitos': owners, 'relaciones': relation_ids, 'diagnostico': d})
        if d['severidad'] == 'ERROR' and (not owners or (d.get('codigo') or '').endswith('.Syntax')):
            blockers.append('error_no_atribuible_o_sintaxis:' + d['archivo'])
    if len(model['relaciones']) != len({r['id'] for r in model['relaciones']}):
        blockers.append('identidad_relacion_duplicada')
    for relation in model['relaciones']:
        if len([s for s in packages if s['archivo']==relation['archivo'] and inside(s['posicion'],relation['posicion'])])!=1:
            blockers.append('relacion_fuera_de_paquete:' + relation['archivo'])
    for ref in model['referencias']:
        if ref['archivo'] not in declared: blockers.append('referencia_fuera_revision')
    return {
        'revision': 'sha256:' + revision,
        'procedencia': {'jar_sha256': jar_sha256, 'biblioteca_sha256': library_sha256,
                         'extractor_sha256': extractor_sha256,
                         'modelo_sha256': digest(json.dumps(model,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()),
                         'archivos': entries},
        'bloqueos': sorted(set(blockers)), 'paquetes': by_name,
        'dependencias': {k: [{'destino': x['destino'], 'archivo': x['destino_archivo'],
                              'visibilidad': x['visibilidad'], 'posicion': x['posicion']}
                             for x in v] for k, v in imports.items()},
        'miembros': members, 'diagnosticos_atribuidos': diagnostics,
        '_importaciones': imports, '_miembros': members, '_modelo': model,
    }


def evaluar(cert, policy):
    """Emite resultados para el subconjunto certificado y conserva evidencia de cierre."""
    model, imports, members = cert['_modelo'], cert['_importaciones'], cert['_miembros']
    packages = cert['paquetes']
    results = []

    def closure(root):
        visited, queue, failures = set(), deque([root]), []
        while queue:
            name = queue.popleft()
            if name in visited: continue
            visited.add(name)
            for imp in imports.get(name, []):
                dest = imp['destino']
                if dest in packages: queue.append(dest)
                elif dest != 'ScalarValues': failures.append('dependencia_no_acreditada:' + str(dest))
        return sorted(visited), failures

    def visible(scope, exported=False, visiting=None):
        if visiting is None: visiting=set()
        if scope in visiting:return [], ['importacion_ciclica']
        visiting=visiting | {scope}
        found=[m for m in members.get(scope, []) if not exported or m['visibilidad']=='public']
        failures=[]
        for imp in imports.get(scope, []):
            if exported and imp['visibilidad']!='public':continue
            if imp['destino'] in packages:
                more, more_fail=visible(imp['destino'], True, visiting)
                found.extend(more);failures.extend(more_fail)
            elif imp['destino']!='ScalarValues':failures.append('importacion_no_resuelta')
        return found, failures

    def scope_of(record):
        found=[s for s in packages.values() if s['archivo']==record['archivo'] and inside(s['posicion'],record['posicion'])]
        return found[0]['nombre'] if len(found)==1 else None

    def relevant_diagnostics(scope, relation=None):
        closure_names, failures=closure(scope)
        hits=[d for d in cert['diagnosticos_atribuidos']
              if d['diagnostico']['severidad']=='ERROR' and
              (set(d['ambitos']) & set(closure_names))]
        return closure_names, hits, failures

    for ref in model['referencias']:
        scope=scope_of(ref)
        visited, hits, failures=relevant_diagnostics(scope) if scope else ([], [], ['ambito_de_referencia_desconocido'])
        names, visible_fail=visible(scope) if scope else ([], ['ambito_desconocido'])
        failures.extend(visible_fail)
        observed=ref.get('destino_observado')
        explicit=qualified_spelling(ref)
        simple=observed.split('::')[-1] if observed else None
        candidates=sorted({m['nombre_cualificado'] for m in names if m['nombre']==simple}) if simple else []
        own_hits=[d for d in hits if ref['relacion'] in d['relaciones']]
        evidence={'referencia':ref['id'],'ambito':scope,'cierre':visited,'destino_observado':observed,
                  'candidatos':candidates,'diagnosticos':hits,'revision':cert['revision']}
        reason=sorted(set(cert['bloqueos']+failures))
        if len(candidates)>1 and not (explicit and explicit==observed):reason.append('nombre_importado_ambiguo')
        if explicit and explicit!=observed:reason.append('nombre_cualificado_no_coincidente')
        if explicit and explicit==observed:
            direct=[m for v in members.values() for m in v if m['nombre_cualificado']==observed]
            if len(direct)!=1 or (direct[0]['visibilidad']!='public' and direct[0]['dueno']!=scope):
                reason.append('destino_cualificado_no_visible_o_no_unico')
        if ref['estado']=='resuelta' and not candidates:
            # Puede ser una referencia cualificada fuera del ámbito local, admitida
            # solo si apunta a un miembro único declarado en la revisión.
            if len([m for v in members.values() for m in v if m['nombre_cualificado']==observed])!=1:
                reason.append('destino_sin_prueba_de_visibilidad')
        if ref['estado']=='resuelta' and candidates and observed not in candidates:
            reason.append('destino_incompatible_con_importaciones')
        if any(d not in own_hits for d in hits):reason.append('error_en_dependencia')
        if own_hits and ref['estado']=='resuelta':reason.append('diagnostico_en_relacion')
        if ref['estado']=='no_resuelta':
            if reason or len(own_hits)!=1 or not (own_hits[0]['diagnostico'].get('codigo') or '').endswith('.Linking'):
                state='no_evaluable'
            else:state='incumple'
        elif ref['estado']=='resuelta' and not reason:state='cumple'
        else:state='no_evaluable'
        results.append({'regla':'E01','contexto':ref['id'],'estado':state,'motivos':sorted(set(reason)), 'evidencia':evidence})

    requirements=[m for m in model['elementos'] if m['tipo']=='RequirementUsage']
    for name in policy:
        reqs=[m for m in requirements if m.get('nombre_cualificado')==name]
        reason=list(cert['bloqueos'])
        if len(reqs)!=1:reason.append('requisito_politica_no_unico')
        req=reqs[0] if len(reqs)==1 else None
        matched=[r for r in model['relaciones'] if req and r['tipo']=='verificacion' and r['requisito']==req['id'] and r['caso_verificacion']]
        for relation in matched:
            endpoint_id=relation['id']+'/requisito_verificado'
            endpoint=next((x for x in results if x['regla']=='E01' and x['contexto']==endpoint_id),None)
            if endpoint is None or endpoint['estado']!='cumple':reason.append('extremo_de_verificacion_no_acreditado')
        visited=set()
        for r in matched:
            s=scope_of(r)
            if s is None:reason.append('ambito_vinculo_desconocido');continue
            c,h,f=relevant_diagnostics(s)
            visited.update(c);reason.extend(f)
            if h:reason.append('diagnostico_en_cierre_del_vinculo')
            names, vf=visible(s);reason.extend(vf)
            verification_ref=next((x for x in model['referencias'] if x['relacion']==r['id'] and x['rol']=='requisito_verificado'),None)
            explicit=qualified_spelling(verification_ref) if verification_ref else None
            if req and len({m['nombre_cualificado'] for m in names if m['nombre']==req['nombre']})>1 and explicit!=req['nombre_cualificado']:
                reason.append('requisito_importado_ambiguo')
        if not matched:
            # La ausencia requiere recorrer todas las unidades de la revisión y
            # descartar cualquier vínculo incompleto o diagnóstico de error.
            visited.update(packages)
            if any(d['diagnostico']['severidad']=='ERROR' for d in cert['diagnosticos_atribuidos']):
                reason.append('error_en_universo_de_busqueda')
            if any(r['tipo']=='verificacion' and (not r['requisito'] or not r['caso_verificacion']) for r in model['relaciones']):
                reason.append('vinculo_no_resuelto_en_universo')
            for s in packages:
                _, f=visible(s);reason.extend(f)
            for relation in model['relaciones']:
                if relation['tipo'] != 'verificacion' or not req:continue
                source_scope=scope_of(relation)
                if source_scope:
                    names, _=visible(source_scope)
                    candidates={m['nombre_cualificado'] for m in names if m['nombre']==req['nombre']}
                    if req['nombre_cualificado'] in candidates and len(candidates)>1:
                        reason.append('requisito_importado_ambiguo')
        state='no_evaluable' if reason else 'cumple' if matched else 'incumple'
        results.append({'regla':'T02','contexto':name,'estado':state,'motivos':sorted(set(reason)),
                        'evidencia':{'requisito':req['id'] if req else None,'vinculos':[r['id'] for r in matched],
                                    'ambitos_visitados':sorted(visited),'revision':cert['revision']}})
    return results
