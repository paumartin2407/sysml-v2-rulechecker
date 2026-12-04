import java.nio.file.*;
import java.util.*;
import java.security.MessageDigest;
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

public class ExtractScope extends SysMLUtil {
  final Path root; final Gson gson = new GsonBuilder().disableHtmlEscaping().serializeNulls().create();
  final List<Map<String,Object>> elements = new ArrayList<>(), relations = new ArrayList<>(), refs = new ArrayList<>(), diagnostics = new ArrayList<>();
  final List<Map<String,Object>> scopes = new ArrayList<>(), imports = new ArrayList<>(), members = new ArrayList<>();
  final List<Map<String,Object>> typings = new ArrayList<>();
  final List<Map<String,Object>> libraryMembers = new ArrayList<>();
  final List<Map<String,Object>> sourceFiles = new ArrayList<>();
  final Map<EObject,String> ids = new IdentityHashMap<>();
  ExtractScope(Path root) { this.root=root; }
  static Map<String,Object> map(Object... xs) { Map<String,Object> m = new LinkedHashMap<>(); for(int i=0;i<xs.length;i+=2)m.put((String)xs[i],xs[i+1]); return m; }
  String file(EObject e) { if(e==null || e.eResource()==null) return null; try { return root.relativize(Paths.get(java.net.URI.create(e.eResource().getURI().toString()))).toString().replace('\\','/'); } catch(Exception ex) { return null; } }
  Map<String,Object> loc(EObject e) { INode n=NodeModelUtils.findActualNodeFor(e); if(n==null)return map("linea",null,"columna",null,"desplazamiento",null,"longitud",null); var lc=NodeModelUtils.getLineAndColumn(n.getRootNode(),n.getOffset()); return map("linea",lc.getLine(),"columna",lc.getColumn(),"desplazamiento",n.getOffset(),"longitud",n.getLength()); }
  String id(EObject o) { if(o==null)return null; return ids.get(o); }
  void topology(EObject o) {
    if(!(o instanceof Element e))return;
    String f=file(o); if(f==null)return;
    String q=e.getQualifiedName();
    if(o instanceof Namespace n && id(o)!=null)
      scopes.add(map("id",id(o),"nombre",q,"tipo",o.eClass().getName(),"archivo",f,"posicion",loc(o),"dueno_id",id(n.getOwningNamespace())));
    if(o instanceof org.omg.sysml.lang.sysml.Import imp) {
      Namespace owner=imp.getImportOwningNamespace();
      if(owner==null)owner=imp.getOwningNamespace();
      Element target=imp instanceof NamespaceImport ni ? ni.getImportedNamespace() : imp instanceof MembershipImport mi && mi.getImportedMembership()!=null ? mi.getImportedMembership().getMemberElement():null;
      imports.add(map("tipo",o.eClass().getName(),"archivo",f,"posicion",loc(o),"dueno_id",id(owner),"destino_id",target!=null&&!target.eIsProxy()?id(target):null,"destino",target!=null&&!target.eIsProxy()?target.getQualifiedName():null,"destino_archivo",target!=null&&!target.eIsProxy()?file(target):null,"visibilidad",imp.getVisibility()!=null?imp.getVisibility().getLiteral():null,"recursiva",imp.isRecursive(),"importar_todo",imp.isImportAll()));
    }
    if(o instanceof FeatureTyping typing) {
      Feature typed=typing.getTypedFeature();
      Type type=typing.getType();
      INode node=NodeModelUtils.findActualNodeFor(o);
      if(node==null || typed==null || id(typed)==null)return;
      typings.add(map("archivo",f,"posicion",loc(o),"texto_fuente",node.getText(),
        "feature_id",id(typed),"feature_tipo",typed!=null?typed.eClass().getName():null,
        "feature_nombre",typed!=null?typed.getQualifiedName():null,
        "tipo_id",type!=null&&!type.eIsProxy()?id(type):null,
        "tipo_nombre",type!=null&&!type.eIsProxy()?type.getQualifiedName():null,
        "tipo_proxy",type!=null&&type.eIsProxy(),"tipo_metatipo",type!=null&&!type.eIsProxy()?type.eClass().getName():null,
        "tipo_archivo",type!=null&&!type.eIsProxy()?file(type):null));
    }
    if(e.getDeclaredName()!=null) {
      Namespace owner=e.getOwningNamespace();
      OwningMembership membership=e.getOwningMembership();
      members.add(map("id",id(o),"nombre",e.getDeclaredName(),"nombre_cualificado",q,"tipo",o.eClass().getName(),"archivo",f,"posicion",loc(o),"dueno_id",id(owner),"visibilidad",membership!=null&&membership.getVisibility()!=null?membership.getVisibility().getLiteral():null));
    }
  }
  void collect(EObject o) {
    if(!(o instanceof Element e)) return;
    boolean normal = NodeModelUtils.findActualNodeFor(o)!=null && !(o instanceof SatisfyRequirementUsage) && (o instanceof org.omg.sysml.lang.sysml.Package || o instanceof PartDefinition || o instanceof AttributeDefinition || o instanceof AttributeUsage || o instanceof PartUsage || o instanceof ConnectionUsage || o instanceof RequirementUsage || o instanceof VerificationCaseUsage);
    boolean relation = o instanceof SatisfyRequirementUsage || o instanceof RequirementVerificationMembership || o instanceof ConnectionUsage;
    if(!normal && !relation)return;
    String f=file(o); if(f==null)return;
    Map<String,Object> position=loc(o);
    Object offset=position.get("desplazamiento");
    String local=offset==null ? "sin-posicion:"+o.eResource().getURIFragment(o) : offset.toString();
    String id=f+"#"+o.eClass().getName()+"@"+local;
    ids.put(o,id);
    if(normal) elements.add(map("id",id,"tipo",o.eClass().getName(),"nombre",e.getDeclaredName(),"nombre_cualificado",e.getQualifiedName(),"archivo",f,"posicion",position,"dueno_id",target(e.getOwningNamespace())));
  }
  String target(Element e) { return e!=null && !e.eIsProxy() ? id(e) : null; }
  void reference(EObject from, String role, Element e) {
    String fromId=id(from), target=target(e); Map<String,Object> where=loc(from);
    INode sourceNode=NodeModelUtils.findActualNodeFor(from);
    String sourceText=sourceNode!=null?sourceNode.getText():null;
    String status=target!=null?"resuelta":(e!=null && e!=from && !e.eIsProxy() && e.getQualifiedName()!=null ? "no_representada" : "no_resuelta");
    refs.add(map("id",fromId+"/"+role,"relacion",fromId,"rol",role,"destino",target,"estado",status,"destino_observado", e!=null && !e.eIsProxy() ? e.getQualifiedName() : null,"archivo",file(from),"posicion",where,"texto_fuente",sourceText));
  }
  void relation(EObject o) {
    if(o instanceof ConnectionUsage c) {
      Element source=c.getSource().size()==1?c.getSource().get(0):null;
      Element destination=c.getTarget().size()==1?c.getTarget().get(0):null;
      reference(o,"origen",source); reference(o,"destino",destination);
      relations.add(map("id",id(o),"tipo","conexion","metatipo",o.eClass().getName(),"nombre",c.getDeclaredName(),"archivo",file(o),"posicion",loc(o),"origen",target(source),"destino",target(destination),"dueno_id",target(c.getOwningNamespace()),"numero_origenes",c.getSource().size(),"numero_destinos",c.getTarget().size()));
    }
    if(o instanceof SatisfyRequirementUsage s) {
      reference(o,"requisito",s.getSatisfiedRequirement()); reference(o,"componente",s.getSatisfyingFeature());
      relations.add(map("id",id(o),"tipo","satisfaccion","metatipo",o.eClass().getName(),"nombre",s.getDeclaredName(),"archivo",file(o),"posicion",loc(o),"requisito",target(s.getSatisfiedRequirement()),"componente",target(s.getSatisfyingFeature()),"dueno_id",target(s.getOwningNamespace())));
    }
    if(o instanceof RequirementVerificationMembership v) {
      VerificationCaseUsage owner=null; for(EObject p=o.eContainer();p!=null;p=p.eContainer()) if(p instanceof VerificationCaseUsage c){owner=c;break;}
      reference(o,"requisito_verificado",v.getVerifiedRequirement());
      relations.add(map("id",id(o),"tipo","verificacion","metatipo",o.eClass().getName(),"nombre",null,"archivo",file(o),"posicion",loc(o),"requisito",target(v.getVerifiedRequirement()),"caso_verificacion",target(owner),"dueno_id",target(owner)));
    }
  }
  void load(Path f, boolean input) { Resource r=getResourceSet().getResource(URI.createURI(f.toUri().toASCIIString()),true); addResourceToIndex(r); if(input)addInputResource(r); }
  static List<EObject> all(Resource r) { List<EObject> a=new ArrayList<>(); var it=r.getAllContents(); while(it.hasNext())a.add(it.next()); return a; }
  public static void main(String[] args) throws Exception {
    if(args.length<2)throw new IllegalArgumentException("biblioteca, raiz y archivos necesarios");
    EPackage.Registry.INSTANCE.put(SysMLPackage.eNS_URI,SysMLPackage.eINSTANCE);
    KerMLStandaloneSetup.doSetup(); Injector injector=new SysMLStandaloneSetup().createInjectorAndDoEMFRegistration();
    Path lib=Paths.get(args[0]).toAbsolutePath(), root=Paths.get(args[1]).toAbsolutePath(); ExtractScope p=new ExtractScope(root);
    List<Path> libraries; try(var paths=Files.walk(lib)){libraries=paths.filter(Files::isRegularFile).filter(f->f.toString().endsWith(".kerml")||f.toString().endsWith(".sysml")).sorted().toList();}
    if(libraries.size()!=94) throw new IllegalArgumentException("La biblioteca 0.62.0 debe contener 94 archivos; se encontraron "+libraries.size());
    for(Path f:libraries)p.load(f,false);
    for(int i=2;i<args.length;i++){
      Path source=root.resolve(args[i]);
      p.sourceFiles.add(map("archivo",args[i].replace('\\','/'),"sha256",HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(source)))));
      p.load(source,true);
    }
    IResourceValidator validator=injector.getInstance(IResourceValidator.class);
    for(Resource r:p.getInputResources()) {
      for(Issue issue:validator.validate(r,CheckMode.ALL,CancelIndicator.NullImpl)) {
        String f=root.relativize(Paths.get(java.net.URI.create(r.getURI().toString()))).toString().replace('\\','/');
        p.diagnostics.add(map("origen","xtext","severidad",issue.getSeverity().toString(),"codigo",issue.getCode(),"mensaje",issue.getMessage(),"archivo",f,"posicion",map("linea",issue.getLineNumber(),"columna",issue.getColumn(),"desplazamiento",issue.getOffset(),"longitud",issue.getLength())));
      }
    }
    for(Resource r:p.getInputResources()) for(EObject o:all(r)){p.collect(o);p.topology(o);}
    for(Resource r:p.getInputResources()) for(EObject o:all(r))if(p.ids.containsKey(o))p.relation(o);
    Set<String> importedLibraries=new HashSet<>();
    Set<String> inputNames=new HashSet<>();for(var f:p.sourceFiles)inputNames.add((String)f.get("archivo"));
    for(var imp:p.imports)if(imp.get("destino")!=null && !inputNames.contains(imp.get("destino_archivo")))importedLibraries.add((String)imp.get("destino"));
    for(Resource r:p.getResourceSet().getResources()) if(!p.getInputResources().contains(r))for(EObject o:all(r))if(o instanceof Element e && e.getDeclaredName()!=null){
      Namespace owner=e.getOwningNamespace();
      if(owner!=null && importedLibraries.contains(owner.getQualifiedName())){
        OwningMembership membership=e.getOwningMembership();
        p.libraryMembers.add(map("nombre",e.getDeclaredName(),"nombre_cualificado",e.getQualifiedName(),
          "metatipo",o.eClass().getName(),"dueno",owner.getQualifiedName(),"archivo",p.file(o),
          "visibilidad",membership!=null&&membership.getVisibility()!=null?membership.getVisibility().getLiteral():null));
      }
    }
    System.out.println("ADAPTER_JSON="+p.gson.toJson(map("elementos",p.elements,"relaciones",p.relations,"referencias",p.refs,"diagnosticos",p.diagnostics,"ambitos",p.scopes,"importaciones",p.imports,"miembros",p.members,"tipados",p.typings,"miembros_biblioteca",p.libraryMembers,"archivos_fuente",p.sourceFiles,"bibliotecas_cargadas",libraries.size())));
  }
}
