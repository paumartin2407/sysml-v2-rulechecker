import json
import sys
from pathlib import Path
import sysmlv2

folder = Path(sys.argv[1])
lib = sys.argv[2]
manifest = json.loads((folder / 'revision.json').read_text())
sources = [(f, (folder / f).read_text(encoding='utf8')) for f in manifest['archivos'] if (folder / f).is_file()]
session = sysmlv2.Session.from_sources(sources)
session.load_library(lib)
units = {idx: (name, text) for idx, name, text in session.units()}
for q in ('A::dron', 'R::autonomia'):
    element = session.resolve(q)
    if element is None:
        continue
    print(q)
    for ref in session.references(element):
        name, source = units[ref.unit]
        print(name, ref.kind, ref.span, ref.name_span, source.encode('utf8')[ref.span[0]:ref.span[1]].decode('utf8'))
