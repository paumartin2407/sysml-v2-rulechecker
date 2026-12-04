// Certifica por requisito la ausencia de verificaciones explícitas. Un vínculo
// positivo se demuestra por sus extremos resueltos, sin exigir cierre global.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function certificarT02({manifest, elements, relations, refs, deps, diags, verifiedFiles,
  rootsOk, supported, scopes, createSearch, caseDir}) {
  const relationById=new Map(relations.map(relation=>[relation.id,relation]));
  const refById=new Map(refs.map(ref=>[ref.id,ref]));
  const elementById=new Map(elements.map(element=>[element.id,element]));
  const verifyRelations=relations.filter(relation=>relation.clase==='verificacion');
  const present=manifest.archivos.filter(file=>file.estado==='presente');
  const writtenVerifyCount=present.reduce((count,file)=>count+
    [...readFileSync(join(caseDir,file.ruta),'utf8').matchAll(/\bverify\b/gu)].length,0);
  const missing=manifest.archivos.filter(file=>file.estado==='ausente');
  const missingDiagnostics=diags.filter(diag=>diag.codigo==='ARCHIVO_AUSENTE').map(diag=>diag.id);
  const failedImport=deps.filter(dep=>dep.estado!=='resuelta'&&dep.estado!=='ausente');
  const missingDep=deps.filter(dep=>dep.estado==='ausente');
  const resolved=ref=>ref && ['resuelta_modelo','resuelta_biblioteca'].includes(ref.estado);
  const isVerifyRef=ref=>ref?.origen_clase==='relacion'&&relationById.get(ref.origen_id)?.clase==='verificacion';

  // Un enlace atribuido directamente a un tipo, a una satisfacción o a una
  // importación no puede ocultar un verify. Las atribuciones dudosas y los
  // errores de sintaxis sí pueden hacerlo.
  const canHideVerify=diag=>{
    if(diag.origen!=='analizador'||diag.severidad!=='error') return false;
    if(diag.clase==='sintaxis') return true;
    if(diag.afectaciones.length!==1||diag.afectaciones[0].certeza!=='directa') return true;
    const impact=diag.afectaciones[0];
    if(impact.clase==='referencia') return isVerifyRef(refById.get(impact.id));
    if(impact.clase==='relacion') return relationById.get(impact.id)?.clase==='verificacion';
    if(impact.clase==='elemento'&&diag.codigo?.startsWith('validate')){
      return !['PartUsage','AttributeUsage','ConnectionUsage','AttributeDefinition'].includes(elementById.get(impact.id)?.metatipo);
    }
    return true;
  };
  const relevantErrors=diags.filter(canHideVerify);
  const allScopes=['a:revision',...scopes.filter(scope=>scope.clase==='paquete'||scope.clase==='propietario').map(scope=>scope.id)];

  return elements.filter(element=>element.metatipo==='RequirementUsage').map(requirement=>{
    const candidates=verifyRelations.filter(relation=>{
      const end=relation.extremos.find(item=>item.rol==='requisito');
      return end?.destino_id==null||end.destino_id===requirement.id;
    });
    const blocks=[];
    for(const file of missing) blocks.push({causa:'archivo_ausente',id:`a:archivo:${file.ruta}`,
      detalle:`${file.ruta} puede contener una verificación del requisito`});
    if(!manifest.ambito_declarado_completo||!rootsOk||!supported||verifiedFiles.length!==present.length){
      blocks.push({causa:'forma_no_certificada',id:null,detalle:'La revisión o sus construcciones no permiten cerrar la búsqueda de verify'});
    }
    if(writtenVerifyCount!==verifyRelations.length){
      blocks.push({causa:'forma_no_certificada',id:null,
        detalle:`Se observaron ${writtenVerifyCount} palabras verify y ${verifyRelations.length} relaciones interpretadas`});
    }
    for(const dep of [...failedImport,...missingDep]) blocks.push({causa:'importacion_pendiente',id:dep.id,
      detalle:`Dependencia ${dep.id} sin resolución acreditada`});
    for(const diag of relevantErrors) blocks.push({causa:'diagnostico',id:diag.id,
      detalle:'El error puede ocultar o alterar una verificación explícita'});
    for(const relation of candidates){
      const reqEnd=relation.extremos.find(end=>end.rol==='requisito');
      const caseEnd=relation.extremos.find(end=>end.rol==='caso_verificacion');
      const ref=refById.get(reqEnd?.referencia_id);
      if(reqEnd?.destino_id===null||!resolved(ref)){
        blocks.push({causa:'atribucion_indeterminada',id:ref?.id??relation.id,
          detalle:'Un verify observado carece de requisito resuelto'});
      }else if(reqEnd.destino_id===requirement.id&&!caseEnd?.destino_id){
        blocks.push({causa:'atribucion_indeterminada',id:relation.id,
          detalle:'La verificación del requisito carece de caso resuelto'});
      }
    }
    const diagnosticIds=[...new Set([...missingDiagnostics,...relevantErrors.map(diag=>diag.id)])];
    const search=createSearch(`b:verify:req:${requirement.id}`,'verificaciones','a:revision',verifiedFiles,
      deps.map(dep=>dep.id),candidates.map(relation=>relation.id),diagnosticIds,blocks,allScopes);
    search.metodo='emf_verify_fuente_manifest_0.4.0';
    return search;
  });
}
