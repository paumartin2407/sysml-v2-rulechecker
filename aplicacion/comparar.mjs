// Comparación de hallazgos entre ejecuciones guardadas; no modifica los informes.
const serializar=value=>JSON.stringify(normalizar(value));
const normalizar=value=>Array.isArray(value)?value.map(normalizar).sort((a,b)=>
  JSON.stringify(a).localeCompare(JSON.stringify(b))):value&&typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalizar(value[key])])):value;

function identidades({modelo,informe}){
  const contexts=informe.contextos;
  const sources={elemento:modelo.elementos,relacion:modelo.relaciones,referencia:modelo.referencias};
  const counts=new Map();
  const candidate=context=>context.id_persistente?
    `persistente:${context.clase}:${context.tipo}:${context.id_persistente}`:
    context.nombre_cualificado?`nombre:${context.clase}:${context.tipo}:${context.nombre_cualificado}`:null;
  for(const context of contexts){
    const key=candidate(context);
    if(key) counts.set(key,(counts.get(key)??0)+1);
  }
  return new Map(contexts.map(context=>{
    const key=candidate(context);
    if(!key||counts.get(key)!==1) return [context.id,null];
    if(!context.id_persistente&&sources[context.clase]&&
      sources[context.clase].filter(item=>(item.metatipo??item.clase)===context.tipo&&
        item.nombre_cualificado===context.nombre_cualificado).length!==1) return [context.id,null];
    return [context.id,key];
  }));
}

function indice(ejecucion,side){
  const {informe}=ejecucion,identity=identidades(ejecucion);
  const contextos=new Map(informe.contextos.map(context=>[context.id,context]));
  const hallazgos=new Map();
  for(const finding of informe.hallazgos.filter(item=>item.resultado_id!==null)){
    const group=hallazgos.get(finding.resultado_id)??[];
    group.push(finding);
    hallazgos.set(finding.resultado_id,group);
  }
  const checks=new Map();
  for(const result of informe.resultados){
    const origin=identity.get(result.contexto_id);
    const role=result.regla==='E03'?`\0${result.evidencia.valores?.rol??''}`:'';
    const key=origin?`${result.regla}\0${result.version_regla}\0${origin}${role}`:
      `${side}:sin_identidad:${result.id}`;
    checks.set(key,{result,context:contextos.get(result.contexto_id),findings:hallazgos.get(result.id)??[],origin});
  }
  for(const [index,finding] of informe.hallazgos.filter(item=>item.resultado_id===null).entries()){
    checks.set(`${side}:diagnostico:${index}`,{result:null,context:contextos.get(finding.contexto_id),
      findings:[finding],origin:null});
  }
  return checks;
}

const suficiente=result=>result&&['cumple','incumple'].includes(result.estado)&&result.cobertura.estado==='suficiente';
const versionesIguales=(left,right)=>serializar(left.ejecucion.versiones)===serializar(right.ejecucion.versiones);
const politicasIguales=(left,right)=>serializar(left?.evidencia.parametros)===serializar(right?.evidencia.parametros);
const seleccionada=(report,rule)=>rule&&report.configuracion_efectiva.reglas_activas[rule]===true;

function incorporacionIdentificable(previous,current,oldReport,newReport){
  const context=current?.context;
  if(previous||!context?.id_persistente||!current.result||!/^E0[1-5]$/u.test(current.result.regla)||
    oldReport.cobertura.estado!=='completa'||!seleccionada(oldReport,current.result.regla)||
    !seleccionada(newReport,current.result.regla)) return false;
  const sameType=oldReport.contextos.filter(item=>item.clase===context.clase&&item.tipo===context.tipo);
  return sameType.every(item=>item.id_persistente!==null&&item.id_persistente!==context.id_persistente);
}

function clasificar(oldItem,newItem,oldReport,newReport,versionMatch){
  const old=oldItem?.result,current=newItem?.result;
  if(!oldItem?.origin&&!newItem?.origin) return ['indeterminada','identidad_ambigua_o_ausente'];
  const rule=old?.regla??current?.regla;
  if(!seleccionada(oldReport,rule)||!seleccionada(newReport,rule)) return ['indeterminada','regla_no_seleccionada'];
  if(!versionMatch) return ['indeterminada','versiones_de_herramientas_distintas'];
  if(old&&current&&!politicasIguales(old,current)) return ['indeterminada','politica_relevante_distinta'];
  if(oldItem?.findings.length&&newItem?.findings.length){
    if(old?.estado==='incumple'&&current?.estado==='incumple'&&suficiente(old)&&suficiente(current))
      return ['persistente','incumplimiento_en_ambas_ejecuciones'];
    if(old?.estado==='no_evaluable'&&current?.estado==='no_evaluable'&&
      serializar(old.motivo)===serializar(current.motivo)) return ['persistente','limitacion_conservada'];
    return ['indeterminada','estado_o_motivo_no_comparable'];
  }
  if(oldItem?.findings.length){
    if(old?.estado==='incumple'&&current?.estado==='cumple'&&suficiente(old)&&suficiente(current))
      return ['resuelto','incumple_a_cumple'];
    return ['indeterminada',old?.estado==='no_evaluable'&&suficiente(current)?
      'cobertura_recuperada_sin_defecto_previo':'falta_comprobacion_concluyente_actual'];
  }
  if(newItem?.findings.length){
    if(current?.estado==='incumple'&&suficiente(current)&&old?.estado==='cumple'&&suficiente(old))
      return ['nuevo','cumple_a_incumple'];
    if(current?.estado==='incumple'&&suficiente(current)&&
      incorporacionIdentificable(oldItem,newItem,oldReport,newReport)) return ['nuevo','incorporacion_con_id_persistente'];
    return ['indeterminada','falta_cumplimiento_previo_o_incorporacion_acreditada'];
  }
  return ['indeterminada','sin_hallazgos_comparables'];
}

export function compararEjecuciones(anterior,actual){
  if(!anterior?.id_ejecucion||!actual?.id_ejecucion||!anterior.modelo||!actual.modelo||
    !anterior.informe||!actual.informe) throw new TypeError('Se requieren dos ejecuciones con modelo e informe');
  const oldIndex=indice(anterior,'anterior'),newIndex=indice(actual,'actual');
  const versionMatch=versionesIguales(anterior.informe,actual.informe);
  const avisos=[];
  if(!versionMatch) avisos.push('Las versiones del analizador, adaptador, motor o catálogo difieren; no se atribuyen cambios a una reparación');
  const correspondencias=[];
  for(const key of new Set([...oldIndex.keys(),...newIndex.keys()])){
    const oldItem=oldIndex.get(key),newItem=newIndex.get(key);
    if(!oldItem?.findings.length&&!newItem?.findings.length) continue;
    const [clase,motivo]=clasificar(oldItem,newItem,anterior.informe,actual.informe,versionMatch);
    const rule=oldItem?.result?.regla??newItem?.result?.regla??oldItem?.findings[0]?.regla??newItem?.findings[0]?.regla??null;
    const version=oldItem?.result?.version_regla??newItem?.result?.version_regla??null;
    correspondencias.push({clase,motivo,regla:rule,version_regla:version,
      contexto_anterior_id:oldItem?.result?.contexto_id??oldItem?.context?.id??null,
      contexto_actual_id:newItem?.result?.contexto_id??newItem?.context?.id??null,
      hallazgos_anterior_ids:oldItem?.findings.map(item=>item.id)??[],
      hallazgos_actual_ids:newItem?.findings.map(item=>item.id)??[],
      estado_anterior:oldItem?.result?.estado??null,estado_actual:newItem?.result?.estado??null,
      evidencia_anterior:oldItem?.result?.evidencia??null,evidencia_actual:newItem?.result?.evidencia??null});
  }
  return {anterior_id:anterior.id_ejecucion,actual_id:actual.id_ejecucion,
    correspondencias,avisos};
}
