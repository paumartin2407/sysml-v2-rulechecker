const form=document.querySelector('#analisis');
const status=document.querySelector('#estado');
const button=document.querySelector('#enviar');
const profileField=document.querySelector('#perfil');
const profileStatus=document.querySelector('#perfil-estado');
const revisionKey='sysml-v2-rulechecker:revision-actual';
const encoder=new TextEncoder();
let revisionSequence=0;

const selectedFiles=()=>[...document.querySelector('#archivos').files,...document.querySelector('#carpeta').files]
  .map(file=>({file,ruta:file.webkitRelativePath||file.name})).filter(item=>item.ruta.endsWith('.sysml'));
const hex=bytes=>[...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
const sha256=bytes=>crypto.subtle.digest('SHA-256',bytes).then(hex);
function comparePaths(a,b){
  const left=encoder.encode(a.ruta),right=encoder.encode(b.ruta);
  for(let i=0;i<Math.min(left.length,right.length);i++) if(left[i]!==right[i]) return left[i]-right[i];
  return left.length-right.length;
}
async function updateRevisionIdentity(){
  const sequence=++revisionSequence,files=selectedFiles();
  if(!files.length){sessionStorage.removeItem(revisionKey);return null;}
  const entries=[];
  for(const {file,ruta} of files){
    entries.push({ruta,estado:'presente',sha256:await sha256(await file.arrayBuffer())});
  }
  for(const ruta of document.querySelector('#ausentes').value.split(/\r?\n/u).map(value=>value.trim()).filter(Boolean))
    entries.push({ruta,estado:'ausente',sha256:null});
  entries.sort(comparePaths);
  const text=entries.map(item=>`${item.ruta}\t${item.estado}\t${item.sha256??'-'}\n`).join('');
  const id=`sha256:${await sha256(encoder.encode(text))}`;
  if(sequence===revisionSequence) sessionStorage.setItem(revisionKey,id);
  return id;
}
for(const selector of ['#archivos','#carpeta','#ausentes','#dependencias']){
  document.querySelector(selector).addEventListener(selector==='#ausentes'||selector==='#dependencias'?'input':'change',()=>{
    updateRevisionIdentity().catch(()=>sessionStorage.removeItem(revisionKey));
  });
}

async function saveProfile(){
  const profile=JSON.parse(profileField.value);
  const response=await fetch('/api/perfil',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)});
  const body=await response.json();
  if(!response.ok) throw new Error(body.mensaje||'El perfil no es válido');
  profileField.value=JSON.stringify(body,null,2);
  profileStatus.className='ok';
  profileStatus.textContent='Perfil guardado';
  return body;
}
document.querySelector('#guardar-perfil').addEventListener('click',async()=>{
  try{await saveProfile();}
  catch(error){profileStatus.className='error';profileStatus.textContent=error.message;}
});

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
    const files=selectedFiles();
    if(!files.length) throw new Error('Seleccione al menos un archivo .sysml');
    const archivos=[];
    for(const {file,ruta} of files){
      archivos.push({ruta,contenido_base64:base64(new Uint8Array(await file.arrayBuffer()))});
    }
    const perfil=await saveProfile();
    const dependencias=JSON.parse(document.querySelector('#dependencias').value);
    const archivos_ausentes=document.querySelector('#ausentes').value.split(/\r?\n/u).map(value=>value.trim()).filter(Boolean);
    await updateRevisionIdentity();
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
