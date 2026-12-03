import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
VERSION = "0.1.2"
JAR_SHA256 = "b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350"
LIB_SHA256 = "4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f"

def digest(data): return hashlib.sha256(data).hexdigest()
def verify_distribution(jar, library):
    jar_hash = digest(jar.read_bytes())
    paths = sorted((p for p in library.rglob("*") if p.is_file() and p.suffix in (".kerml", ".sysml")), key=lambda p:p.relative_to(library).as_posix())
    entries = [{"archivo":p.relative_to(library).as_posix(),"sha256":digest(p.read_bytes())} for p in paths]
    library_hash = digest(json.dumps(entries, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf8"))
    if jar_hash != JAR_SHA256 or len(entries) != 94 or library_hash != LIB_SHA256:
        raise ValueError("El JAR o las bibliotecas no coinciden con la distribución piloto 0.62.0 verificada")
    return jar_hash, library_hash

def at(source, diagnostic):
    if source.get("archivo") != diagnostic.get("archivo"): return False
    pos, issue = source.get("posicion") or {}, diagnostic.get("posicion") or {}
    start, length, offset = pos.get("desplazamiento"), pos.get("longitud"), issue.get("desplazamiento")
    return isinstance(start, int) and isinstance(length, int) and isinstance(offset, int) and start <= offset < start + length

def make_result(rule, context, state, evidence, reason=None):
    return {"id": rule + ":" + context, "regla": rule, "version_regla": VERSION, "contexto": context, "estado": state, "evidencia": evidence, "motivo": reason}

def evaluate(model, scope, policy):
    diagnostics, refs, relations, elements = (model[k] for k in ("diagnosticos", "referencias", "relaciones", "elementos"))
    errors = [d for d in diagnostics if d.get("severidad") == "ERROR"]
    syntax = [d for d in errors if (d.get("codigo") or "").endswith(".Syntax")]
    links = [d for d in errors if (d.get("codigo") or "").endswith(".Linking")]
    namespace = [d for d in links if "reference to Namespace" in d.get("mensaje", "")]
    ambiguity = [d for d in diagnostics if d.get("codigo") == "validateNamespaceDistinguishablity"]
    reasons = []
    if ambiguity: reasons.append("Hay nombres ambiguos en la revisión")
    if not scope["declarado_completo"]: reasons.append("La revisión no se ha declarado completa")
    if scope["faltantes"]: reasons.append("Faltan archivos declarados")
    if syntax: reasons.append("Hay errores de sintaxis en la revisión")
    if namespace: reasons.append("Hay importaciones o ámbitos sin resolver")
    results = []
    for ref in refs:
        related = [d for d in errors if at(ref, d)]
        associated_links = [d for d in links if at(ref, d)]
        unresolved_siblings = [r for r in refs if r["relacion"] == ref["relacion"] and r["estado"] != "resuelta"]
        evidence = {"referencia": ref["id"], "rol": ref["rol"], "destino": ref.get("destino"), "archivo": ref["archivo"], "posicion": ref["posicion"], "diagnosticos": related, "diagnosticos_ambito": syntax + namespace + ambiguity, "archivos_faltantes": list(scope["faltantes"])}
        if ref["estado"] == "resuelta" and not reasons and not related:
            results.append(make_result("E01", ref["id"], "cumple", evidence))
        elif ref["estado"] == "no_resuelta" and not reasons and len(unresolved_siblings) == 1 and associated_links:
            # Other unresolved links outside the reference can indicate an incomplete context.
            other_errors = [d for d in errors if d not in associated_links]
            if other_errors:
                results.append(make_result("E01", ref["id"], "no_evaluable", evidence, "Hay otros errores y el ámbito es incierto"))
            else:
                results.append(make_result("E01", ref["id"], "incumple", evidence, "Destino no resoluble en el ámbito declarado completo"))
        else:
            why = "; ".join(reasons) if reasons else "No hay evidencia suficiente para atribuir el error a esta referencia"
            results.append(make_result("E01", ref["id"], "no_evaluable", evidence, why))
    requirements = [e for e in elements if e["tipo"] == "RequirementUsage"]
    for name in policy:
        matches = [e for e in requirements if e.get("nombre_cualificado") == name]
        if len(matches) != 1:
            results.append(make_result("T02", name, "no_evaluable", {"politica": name, "coincidencias": len(matches)}, "No se ha identificado un requisito único de la política"))
            continue
        req = matches[0]
        matched = [r for r in relations if r["tipo"] == "verificacion" and r.get("requisito") == req["id"] and r.get("caso_verificacion")]
        unknown = [r for r in relations if r["tipo"] == "verificacion" and (not r.get("requisito") or not r.get("caso_verificacion"))]
        evidence = {"requisito": req["id"], "nombre_cualificado": name, "archivo": req["archivo"], "posicion": req["posicion"], "vinculos": [r["id"] for r in matched], "recuento": len(matched), "diagnosticos_ambito": errors + ambiguity, "archivos_faltantes": list(scope["faltantes"])}
        if reasons or links or unknown or errors:
            why = "; ".join(reasons) if reasons else "Hay diagnósticos de error o vínculos sin resolver en el ámbito"
            results.append(make_result("T02", req["id"], "no_evaluable", evidence, why))
        else:
            results.append(make_result("T02", req["id"], "cumple" if matched else "incumple", evidence, None if matched else "No hay vínculo de verificación explícito en el ámbito completo"))
    return results, reasons

def prepare(manifest_path):
    config = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    if not isinstance(config, dict): raise ValueError("El manifiesto debe ser un objeto JSON")
    allowed = {"archivos", "ambito_completo", "politica_t02"}
    if set(config) != allowed: raise ValueError("El manifiesto debe contener exactamente archivos, ambito_completo y politica_t02")
    if not isinstance(config["ambito_completo"], bool): raise ValueError("ambito_completo debe ser booleano")
    if not isinstance(config["archivos"], list) or not config["archivos"] or not all(isinstance(x,str) and x for x in config["archivos"]): raise ValueError("archivos debe ser una lista no vacía de rutas")
    if len(set(config["archivos"])) != len(config["archivos"]): raise ValueError("archivos contiene duplicados")
    if not isinstance(config["politica_t02"], list) or not all(isinstance(x,str) and x for x in config["politica_t02"]) or len(set(config["politica_t02"])) != len(config["politica_t02"]): raise ValueError("politica_t02 debe ser una lista sin duplicados de nombres cualificados")
    base = manifest_path.parent.resolve()
    present, missing, entries = [], [], []
    for raw in sorted(config["archivos"]):
        path = Path(raw)
        if path.is_absolute() or path.suffix != ".sysml" or ".." in path.parts: raise ValueError("Cada archivo debe ser una ruta relativa .sysml dentro del manifiesto")
        full = (base/path).resolve()
        if not full.is_relative_to(base): raise ValueError("Archivo fuera de la revisión")
        name=path.as_posix()
        if full.is_file(): present.append(name); entries.append({"archivo":name,"sha256":digest(full.read_bytes())})
        else: missing.append(name); entries.append({"archivo":name,"sha256":None})
    revision = digest(json.dumps(entries,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode("utf8"))
    return config, base, present, {"declarado_completo": config["ambito_completo"], "archivos": entries, "faltantes": missing, "id_revision": "sha256:"+revision}

def command_version(executable):
    result = subprocess.run([executable,"-version"],capture_output=True,text=True,encoding="utf-8",errors="replace")
    if result.returncode: raise RuntimeError("No se pudo consultar la versión de " + executable)
    return (result.stderr or result.stdout).strip().splitlines()[0]

def extract(base, files, jar, library, java, javac):
    with tempfile.TemporaryDirectory(prefix="sysml-adaptador-",dir=".") as temp:
        compile_cmd=[javac,"-encoding","UTF-8","-cp",str(jar),"-d",temp,str(HERE/"src"/"Extract.java")]
        r=subprocess.run(compile_cmd,capture_output=True,text=True,encoding="utf-8",errors="replace")
        if r.returncode: raise RuntimeError("Falló la compilación del adaptador: "+r.stderr)
        cmd=[java,"-Xmx2g","-cp",str(Path(temp).resolve())+os.pathsep+str(jar),"Extract",str(library),str(base),*files]
        r=subprocess.run(cmd,capture_output=True,text=True,encoding="utf-8",errors="replace")
        if r.returncode: raise RuntimeError("Falló el analizador: "+r.stderr)
        lines=[line[len("ADAPTER_JSON="):] for line in r.stdout.splitlines() if line.startswith("ADAPTER_JSON=")]
        if len(lines)!=1: raise RuntimeError("El analizador no devolvió una representación interpretable")
        return json.loads(lines[0])

def main():
    p=argparse.ArgumentParser(description="Prototipo de adaptador SysML y reglas E01 y T02")
    p.add_argument("--revision",required=True,help="Manifiesto JSON de archivos y política")
    p.add_argument("--jar",required=True,help="JAR 0.62.0-all de la implementación piloto 2026-08")
    p.add_argument("--biblioteca",required=True,help="Directorio sysml.library de esa distribución")
    p.add_argument("--java",default="java"); p.add_argument("--javac",default="javac")
    p.add_argument("--salida",required=True,help="Archivo del informe JSON")
    args=p.parse_args()
    try:
        manifest=Path(args.revision).resolve(strict=True)
        config,base,files,scope=prepare(manifest)
        jar=Path(args.jar).resolve(strict=True); library=Path(args.biblioteca).resolve(strict=True)
        if not library.is_dir(): raise ValueError("La biblioteca debe ser un directorio")
        jar_hash, library_hash = verify_distribution(jar, library)
        java_version, javac_version = command_version(args.java), command_version(args.javac)
        if files:
            model=extract(base,files,jar,library,args.java,args.javac)
        else:
            model={"elementos":[],"relaciones":[],"referencias":[],"diagnosticos":[],"bibliotecas_cargadas":0}
        if not model["elementos"]:
            results=[]; reasons=["No se ha obtenido contenido utilizable; se detiene la evaluación"]
        else:
            results,reasons=evaluate(model,scope,config["politica_t02"])
        findings=[]
        for result in results:
            if result["estado"] in ("incumple", "no_evaluable"):
                findings.append({"id":"hallazgo:"+result["id"],"resultado":result["id"],"regla":result["regla"],
                    "version_regla":result["version_regla"],"severidad":"informacion" if result["estado"]=="no_evaluable" else ("error" if result["regla"]=="E01" else "advertencia"),
                    "mensaje":result["motivo"],"evidencia":result["evidencia"]})
        summary={state:sum(1 for x in results if x["estado"]==state) for state in ("cumple","incumple","no_evaluable","no_aplicable")}
        report={"version_esquema":"0.1.0", "herramientas":{"analizador":"SysML v2 pilot 2026-08 / 0.62.0", "sha256_jar":jar_hash,"sha256_biblioteca":library_hash,"java":java_version,"javac":javac_version,"adaptador":VERSION,"reglas":VERSION}, "revision":scope,"configuracion":{"politica_t02":config["politica_t02"],"vinculos_t02":["objective_verify"],"referencias_e01":["satisfaccion.requisito","satisfaccion.componente","verificacion.requisito"]},"cobertura":{"estado":"parcial" if reasons or any(d.get("severidad")=="ERROR" for d in model["diagnosticos"]) else "sin_errores_observados_en_subconjunto", "motivos":reasons + (["Hay diagnósticos de error en el modelo"] if any(d.get("severidad")=="ERROR" for d in model["diagnosticos"]) else []),"limites":"Solo referencias de satisfacción y verificación explícitas interpretadas por el adaptador."},"modelo":model,"resultados":results,"hallazgos":findings,"resumen":summary,"fallos":[]}
        Path(args.salida).write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    except (OSError,ValueError,RuntimeError,json.JSONDecodeError) as e:
        print("Error: "+str(e),file=sys.stderr); return 2
    return 0
if __name__=="__main__": sys.exit(main())
