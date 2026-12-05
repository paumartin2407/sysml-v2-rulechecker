import { rutas } from './rutas.mjs';

// Estas proyecciones no alteran las copias guardadas de la revisión ni del perfil.
export function fichaEjecucion(id,respuesta,informe=null,perfil=null){
  return {id_ejecucion:id,url:rutas.ejecucion(id),estado:respuesta.estado,
    ejecucion_estado:respuesta.ejecucion_estado,revision_id:informe?.ejecucion.revision_id??null,
    perfil_nombre:perfil?.nombre??null,resumen:informe?.resumen??null};
}

export function detalleEjecucion(id,respuesta,modelo=null,informe=null,perfil=null,revision=null){
  return {id_ejecucion:id,respuesta,modelo,informe,perfil,revision};
}
