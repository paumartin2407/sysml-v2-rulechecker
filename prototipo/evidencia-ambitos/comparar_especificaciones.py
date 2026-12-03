"""Cotejo reproducible de las cláusulas de importación en PDFs oficiales.

Requiere pypdf. Descarga y valida las dos versiones cuando no se pasan rutas.
"""
import argparse,difflib,hashlib,re,urllib.request
from io import BytesIO
from pathlib import Path
from pypdf import PdfReader

p=argparse.ArgumentParser()
p.add_argument('--formal',type=Path)
p.add_argument('--beta2',type=Path)
args=p.parse_args()
SOURCES={
 'formal':('https://www.omg.org/spec/KerML/1.0/PDF','3bcc96f989bfa9d05cd28e026df3351b795fe8d494187b87bff3db7d96373697'),
 'beta2':('https://raw.githubusercontent.com/Systems-Modeling/SysML-v2-Release/2026-08/doc/1-Kernel_Modeling_Language.pdf','e8b7f33d9dac1a3fdd4eaa64b052608a989b92c580de91fdadb7038d33df99af'),
}
def load(which,path):
    url,expected=SOURCES[which]
    data=path.read_bytes() if path else urllib.request.urlopen(url,timeout=60).read()
    if hashlib.sha256(data).hexdigest()!=expected:raise ValueError('PDF no coincide: '+which)
    reader=PdfReader(BytesIO(data))
    # Solo las páginas que contienen 7.2.5.4 y 8.3.2.4.2–7.
    return '\n'.join((reader.pages[i].extract_text() or '') for i in list(range(45,52))+list(range(145,161)))
a,b=load('formal',args.formal),load('beta2',args.beta2)
clauses=[('7.2.5.4 Imports','7.3 Core'),('8.3.2.4.2 Import','8.3.2.4.3 Membership'),
         ('8.3.2.4.3 Membership','8.3.2.4.4 MembershipImport'),
         ('8.3.2.4.5 Namespace','8.3.2.4.6 NamespaceImport'),
         ('8.3.2.4.6 NamespaceImport','8.3.2.4.7 VisibilityKind'),
         ('8.3.2.4.7 VisibilityKind','8.3.2.4.8 OwningMembership')]
def excerpt(text,start,end):
    start_at=text.find('\n'+start+'\n')
    if start_at<0:raise ValueError(start)
    end_at=text.find('\n'+end+'\n',start_at+1)
    if end_at<0:raise ValueError(end)
    chunk=text[start_at:end_at]
    chunk=re.sub(r'Kernel Modeling Language v1\.[01](?:, Beta 2)?\s+\d+','',chunk)
    chunk=re.sub(r'\d+\s+Kernel Modeling Language v1\.[01](?:, Beta 2)?','',chunk)
    return re.sub(r'\s+',' ',chunk).strip()
for start,end in clauses:
    left,right=excerpt(a,start,end),excerpt(b,start,end)
    print(start, 'identico' if left==right else 'DIFERENTE',
          hashlib.sha256(left.encode()).hexdigest()[:12], hashlib.sha256(right.encode()).hexdigest()[:12])
    if left!=right:
        words_a,words_b=left.split(),right.split()
        matcher=difflib.SequenceMatcher(None,words_a,words_b,autojunk=False)
        for op,i,j,k,l in matcher.get_opcodes():
            if op!='equal':print(' ',op,'«'+' '.join(words_a[i:j])[:160]+'»','=>','«'+' '.join(words_b[k:l])[:160]+'»')
