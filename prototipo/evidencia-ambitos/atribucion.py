"""Prototipo de certificados de dependencia; no extrae ni certifica el grafo SysML.

La fuente del grafo debe demostrar exhaustividad para la revisión y la consulta.
Un grafo declarado por el usuario, por sí solo, no satisface ese requisito.
"""
from collections import deque


def evaluar(consulta, grafo):
    """Devuelve autorización, recorrido y causas. Todos los desconocidos bloquean.

    Cada ámbito es una unidad de dependencia semántica (no necesariamente archivo).
    ``busqueda_ausencia`` exige además un universo de búsqueda cerrado acreditado.
    Los diagnósticos deben asociarse a ámbitos mediante una fuente verificable.
    """
    motivos, recorrido = [], []
    if grafo.get('revision') != consulta.get('revision') or not consulta.get('revision'):
        motivos.append('revision_no_coincide')
    if not grafo.get('extraccion_exhaustiva_verificada', False):
        motivos.append('grafo_no_verificado')
    if not grafo.get('atribucion_diagnosticos_verificada', False):
        motivos.append('atribucion_no_verificada')
    if consulta.get('busqueda_ausencia') and not grafo.get('universo_busqueda_verificado', False):
        motivos.append('universo_no_verificado')
    scopes = grafo.get('ambitos', {})
    pending = deque(consulta.get('raices', []))
    if not pending:
        motivos.append('sin_raices')
    seen = set()
    while pending:
        key = pending.popleft()
        if key in seen:
            continue
        seen.add(key)
        node = scopes.get(key)
        if node is None:
            motivos.append('ambito_ausente:' + key)
            continue
        recorrido.append(key)
        if not node.get('completo', False):
            motivos.append('ambito_incompleto:' + key)
        if not node.get('dependencias_exhaustivas', False):
            motivos.append('dependencias_no_verificadas:' + key)
        for diagnostic in node.get('diagnosticos', []):
            if diagnostic.get('puede_afectar', True) or not diagnostic.get('independencia_verificada', False):
                motivos.append('diagnostico:' + diagnostic.get('id', 'sin_id'))
        pending.extend(node.get('depende_de', []))
    if consulta.get('busqueda_ausencia'):
        # La cobertura también se contrasta con la lista acreditada de ámbitos en
        # los que la política permite declarar el vínculo.
        universe = grafo.get('ambitos_busqueda')
        if not isinstance(universe, list) or not set(universe).issubset(seen):
            motivos.append('busqueda_no_cubre_universo')
    return {'evaluable': not motivos, 'ambitos_visitados': sorted(recorrido),
            'motivos': sorted(set(motivos)), 'revision': consulta.get('revision')}
