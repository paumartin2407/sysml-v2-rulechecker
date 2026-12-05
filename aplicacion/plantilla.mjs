export const escape=value=>String(value??'').replace(/[&<>"']/gu,char=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);

const style=`
  :root{font-family:system-ui,sans-serif;color:#142332;background:#f4f7f8}
  body{max-width:1080px;margin:2rem auto;padding:0 1.2rem;line-height:1.5}
  h1,h2{line-height:1.2} a{color:#145c85} .card{background:white;border:1px solid #d5e0e5;border-radius:10px;padding:1.2rem;margin:1rem 0}
  label{display:block;font-weight:600;margin:.9rem 0 .3rem} input,textarea,button{font:inherit}
  input[type=file],textarea{box-sizing:border-box;width:100%;padding:.55rem;border:1px solid #9aadb8;border-radius:5px;background:white}
  textarea{min-height:8rem;font-family:ui-monospace,monospace;font-size:.9rem}
  button{background:#145c85;color:white;border:0;border-radius:5px;padding:.65rem 1rem;cursor:pointer}
  button:disabled{opacity:.6;cursor:wait} .muted{color:#526371}.error{color:#a12727}.ok{color:#166441}
  table{width:100%;border-collapse:collapse} th,td{text-align:left;vertical-align:top;border-bottom:1px solid #dce5e9;padding:.55rem}
  th{background:#eaf1f4} code,pre{font-family:ui-monospace,monospace} pre{white-space:pre-wrap;overflow-wrap:anywhere}
  .counts{display:flex;flex-wrap:wrap;gap:.7rem}.counts span{padding:.35rem .7rem;border-radius:5px;background:#eaf1f4}
  .pill{display:inline-block;padding:.1rem .5rem;border-radius:5px;background:#eaf1f4}
  .pill.cumple{background:#dcf4e3}.pill.incumple,.pill.fallida,.pill.rechazada{background:#ffe5e2}
  .pill.no_evaluable,.pill.detenida{background:#fff0c8}
  details{margin:.4rem 0} small{color:#526371}
`;
export const page=(title,body)=>`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${style}</style></head><body>${body}</body></html>`;
export const json=value=>escape(JSON.stringify(value,null,2));
export const pill=value=>`<span class="pill ${escape(value)}">${escape(value)}</span>`;

