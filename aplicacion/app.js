const form=document.querySelector('#analisis');
const status=document.querySelector('#estado');
const button=document.querySelector('#enviar');

function base64(bytes){
  let binary='';
  for(let offset=0;offset<bytes.length;offset+=8192){
    binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  }
  return btoa(binary);
}

form.addEventListener('submit',async event=>{
  event.preventDefault();
  button.disabled=true;
  status.className='muted';
  status.textContent='Preparando archivos…';
  try{
    const files=[...document.querySelector('#archivos').files,...document.querySelector('#carpeta').files];
    if(!files.length) throw new Error('Seleccione al menos un archivo .sysml');
    const archivos=[];
    for(const file of files){
      const ruta=file.webkitRelativePath||file.name;
      if(!ruta.endsWith('.sysml')) continue;
      archivos.push({ruta,contenido_base64:base64(new Uint8Array(await file.arrayBuffer()))});
    }
    if(!archivos.length) throw new Error('No hay archivos .sysml seleccionados');
    const perfil=JSON.parse(document.querySelector('#perfil').value);
    const dependencias=JSON.parse(document.querySelector('#dependencias').value);
    const archivos_ausentes=document.querySelector('#ausentes').value.split(/\r?\n/u).map(value=>value.trim()).filter(Boolean);
    status.textContent='Analizando con el piloto…';
    const result=await fetch('/api/analisis',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({archivos,archivos_ausentes,dependencias,ambito_declarado_completo:document.querySelector('#completo').checked,perfil})});
    const body=await result.json();
    if(!result.ok) throw new Error(body.mensaje||'No se pudo preparar la revisión');
    location.assign(body.url);
  }catch(error){
    status.className='error';
    status.textContent=error.message;
    button.disabled=false;
  }
});
