import java.nio.file.*;
import java.util.*;
import com.google.gson.*;
import com.google.inject.Injector;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.*;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.xtext.nodemodel.INode;
import org.eclipse.xtext.nodemodel.util.NodeModelUtils;
import org.eclipse.xtext.util.CancelIndicator;
import org.eclipse.xtext.validation.*;
import org.omg.kerml.xtext.KerMLStandaloneSetup;
import org.omg.sysml.xtext.SysMLStandaloneSetup;
import org.omg.sysml.io.SysMLUtil;
import org.omg.sysml.lang.sysml.*;

public class Extract extends SysMLUtil {
  final Path root; final Gson gson = new GsonBuilder().disableHtmlEscaping().serializeNulls().create();
  final List<Map<String,Object>> elements = new ArrayList<>(), relations = new ArrayList<>(), refs = new ArrayList<>(), diagnostics = new ArrayList<>();
  final Map<EObject,String> ids = new IdentityHashMap<>();
  Extract(Path root) { this.root=root; }
  static Map<String,Object> map(Object... xs) { Map<String,Object> m = new LinkedHashMap<>(); for(int i=0;i<xs.length;i+=2)m.put((String)xs[i],xs[i+1]); return m; }
  String file(EObject e) { if(e==null || e.eResource()==null) return null; try { return root.relativize(Paths.get(java.net.URI.create(e.eResource().getURI().toString()))).toString().replace('\\','/'); } catch(Exception ex) { return null; } }
  Map<String,Object> loc(EObject e) { INode n=NodeModelUtils.findActualNodeFor(e); if(n==null)return map("linea",null,"columna",null,"desplazamiento",null,"longitud",null); var lc=NodeModelUtils.getLineAndColumn(n.getRootNode(),n.getOffset()); return map("linea",lc.getLine(),"columna",lc.getColumn(),"desplazamiento",n.getOffset(),"longitud",n.getLength()); }
  String id(EObject o) { if(o==null)return null; return ids.get(o); }
  void collect(EObject o) {
    if(!(o instanceof Element e)) return;
    boolean normal = (o instanceof PartUsage || o instanceof RequirementUsage || o instanceof VerificationCaseUsage) && e.getDeclaredName()!=null;
    boolean relation = o instanceof SatisfyRequirementUsage || o instanceof RequirementVerificationMembership;
    if(!normal && !relation)return;
    String f=file(o); if(f==null)return;
    Map<String,Object> position=loc(o);
    Object offset=position.get("desplazamiento");
    String local=offset==null ? "sin-posicion:"+o.eResource().getURIFragment(o) : offset.toString();
    String id=f+"#"+o.eClass().getName()+"@"+local;
    ids.put(o,id);
    if(normal) elements.add(map("id",id,"tipo",o.eClass().getName(),"nombre",e.getDeclaredName(),"nombre_cualificado",e.getQualifiedName(),"archivo",f,"posicion",position));
  }
  String target(Element e) { return e!=null && !e.eIsProxy() ? id(e) : null; }
  void reference(EObject from, String role, Element e) {
    String fromId=id(from), target=target(e); Map<String,Object> where=loc(from);
    String status=target!=null?"resuelta":(e!=null && e!=from && !e.eIsProxy() && e.getQualifiedName()!=null ? "no_representada" : "no_resuelta");
    refs.add(map("id",fromId+"/"+role,"relacion",fromId,"rol",role,"destino",target,"estado",status,"destino_observado", e!=null && !e.eIsProxy() ? e.getQualifiedName() : null,"archivo",file(from),"posicion",where));
  }
  void relation(EObject o) {
    if(o instanceof SatisfyRequirementUsage s) {
      reference(o,"requisito",s.getSatisfiedRequirement()); reference(o,"componente",s.getSatisfyingFeature());
      relations.add(map("id",id(o),"tipo","satisfaccion","nombre",s.getDeclaredName(),"archivo",file(o),"posicion",loc(o),"requisito",target(s.getSatisfiedRequirement()),"componente",target(s.getSatisfyingFeature())));
    }
    if(o instanceof RequirementVerificationMembership v) {
      VerificationCaseUsage owner=null; for(EObject p=o.eContainer();p!=null;p=p.eContainer()) if(p instanceof VerificationCaseUsage c){owner=c;break;}
      reference(o,"requisito_verificado",v.getVerifiedRequirement());
      relations.add(map("id",id(o),"tipo","verificacion","nombre",null,"archivo",file(o),"posicion",loc(o),"requisito",target(v.getVerifiedRequirement()),"caso_verificacion",target(owner)));
    }
  }
  void load(Path f, boolean input) { Resource r=getResourceSet().getResource(URI.createURI(f.toUri().toASCIIString()),true); addResourceToIndex(r); if(input)addInputResource(r); }
  static List<EObject> all(Resource r) { List<EObject> a=new ArrayList<>(); var it=r.getAllContents(); while(it.hasNext())a.add(it.next()); return a; }
  public static void main(String[] args) throws Exception {
    if(args.length<2)throw new IllegalArgumentException("biblioteca, raiz y archivos necesarios");
    EPackage.Registry.INSTANCE.put(SysMLPackage.eNS_URI,SysMLPackage.eINSTANCE);
    KerMLStandaloneSetup.doSetup(); Injector injector=new SysMLStandaloneSetup().createInjectorAndDoEMFRegistration();
    Path lib=Paths.get(args[0]).toAbsolutePath(), root=Paths.get(args[1]).toAbsolutePath(); Extract p=new Extract(root);
    List<Path> libraries; try(var paths=Files.walk(lib)){libraries=paths.filter(Files::isRegularFile).filter(f->f.toString().endsWith(".kerml")||f.toString().endsWith(".sysml")).sorted().toList();}
    if(libraries.size()!=94) throw new IllegalArgumentException("La biblioteca 0.62.0 debe contener 94 archivos; se encontraron "+libraries.size());
    for(Path f:libraries)p.load(f,false);
    for(int i=2;i<args.length;i++)p.load(root.resolve(args[i]),true);
    IResourceValidator validator=injector.getInstance(IResourceValidator.class);
    for(Resource r:p.getInputResources()) {
      for(Issue issue:validator.validate(r,CheckMode.ALL,CancelIndicator.NullImpl)) {
        String f=root.relativize(Paths.get(java.net.URI.create(r.getURI().toString()))).toString().replace('\\','/');
        p.diagnostics.add(map("origen","xtext","severidad",issue.getSeverity().toString(),"codigo",issue.getCode(),"mensaje",issue.getMessage(),"archivo",f,"posicion",map("linea",issue.getLineNumber(),"columna",issue.getColumn(),"desplazamiento",issue.getOffset(),"longitud",issue.getLength())));
      }
    }
    for(Resource r:p.getInputResources()) for(EObject o:all(r))p.collect(o);
    for(Resource r:p.getInputResources()) for(EObject o:all(r))if(p.ids.containsKey(o))p.relation(o);
    System.out.println("ADAPTER_JSON="+p.gson.toJson(map("elementos",p.elements,"relaciones",p.relations,"referencias",p.refs,"diagnosticos",p.diagnostics,"bibliotecas_cargadas",libraries.size())));
  }
}
