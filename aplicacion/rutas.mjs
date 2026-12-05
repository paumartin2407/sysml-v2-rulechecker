const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export const idEjecucionValido=id=>typeof id==='string'&&uuid.test(id);
export const archivoSysmlValido=value=>typeof value==='string'&&value.endsWith('.sysml')&&
  !value.includes('\\')&&!/[<>:"|?*\x00-\x1f]/u.test(value)&&
  value.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!part.endsWith(' ')&&!part.endsWith('.'));
const idObligatorio=id=>{
  if(!idEjecucionValido(id)) throw new TypeError('ID de ejecución inválido');
  return id;
};

export const rutas=Object.freeze({
  inicio:'/', formularioScript:'/app.js', resultadosScript:'/resultados.js',
  analisis:'/api/analisis', perfil:'/api/perfil', ejecuciones:'/api/ejecuciones',
  comparacion:'/api/comparacion',
  ejecucion:id=>`/ejecuciones/${idObligatorio(id)}`,
  detalle:id=>`/api/ejecuciones/${idObligatorio(id)}`,
  informeJson:id=>`/ejecuciones/${idObligatorio(id)}/informe.json`,
  modeloJson:id=>`/ejecuciones/${idObligatorio(id)}/modelo-adaptado.json`,
  informeHtml:id=>`/ejecuciones/${idObligatorio(id)}/informe.html`,
  ayuda:id=>`/api/ejecuciones/${idObligatorio(id)}/ayuda`,
  fuente:(id,archivo)=>{
    if(!archivoSysmlValido(archivo)) throw new TypeError('Ruta SysML inválida');
    return `/api/ejecuciones/${idObligatorio(id)}/fuente?archivo=${encodeURIComponent(archivo)}`;
  },
  comparar:(anterior,actual)=>`/api/comparacion?anterior=${idObligatorio(anterior)}&actual=${idObligatorio(actual)}`
});

export function reconocerRuta(method,rawUrl){
  const url=new URL(rawUrl,'http://127.0.0.1');
  const path=url.pathname;
  const fixed={
    'GET /':'inicio', 'GET /app.js':'formulario_script', 'GET /resultados.js':'resultados_script',
    'POST /api/analisis':'analisis', 'GET /api/perfil':'leer_perfil', 'PUT /api/perfil':'guardar_perfil',
    'GET /api/ejecuciones':'listar_ejecuciones'
  };
  const tipo=fixed[`${method} ${path}`];
  if(tipo) return {tipo};
  if(method==='GET'&&path===rutas.comparacion){
    const anterior=url.searchParams.get('anterior'),actual=url.searchParams.get('actual');
    return idEjecucionValido(anterior)&&idEjecucionValido(actual)&&[...url.searchParams.keys()].length===2?
      {tipo:'comparacion',anterior,actual}:{tipo:'solicitud_invalida'};
  }
  const help=path.match(/^\/api\/ejecuciones\/([0-9a-f-]{36})\/ayuda$/u);
  if(method==='POST'&&help&&idEjecucionValido(help[1])) return {tipo:'ayuda',id:help[1]};
  const match=path.match(/^\/(api\/)?ejecuciones\/([0-9a-f-]{36})(?:\/(informe\.json|modelo-adaptado\.json|informe\.html|fuente))?$/u);
  if(method!=='GET'||!match||!idEjecucionValido(match[2])) return {tipo:'no_encontrada'};
  const id=match[2],artifact=match[3];
  if(match[1]){
    if(!artifact) return {tipo:'detalle_ejecucion',id};
    if(artifact==='fuente'){
      const archivo=url.searchParams.get('archivo');
      return archivoSysmlValido(archivo)&&[...url.searchParams.keys()].length===1?{tipo:'fuente',id,archivo}:{tipo:'solicitud_invalida'};
    }
    return {tipo:'no_encontrada'};
  }
  if(!artifact) return {tipo:'pagina_ejecucion',id};
  return {tipo:{'informe.json':'informe_json','modelo-adaptado.json':'modelo_json','informe.html':'informe_html'}[artifact],id};
}
