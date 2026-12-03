import java.nio.file.*;
import java.util.*;
import com.google.gson.*;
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

public class Inspector extends SysMLUtil {
 static Map<String,Object> m(Object...a){Map<String,Object>x=new LinkedHashMap<>();for(int i=0;i<a.length;i+=2)x.put((String)a[i],a[i+1]);return x;}
 static String name(EObject x){if(x instanceof Element e)try{return e.getQualifiedName();}catch(Exception z){}return null;}
 static Map<String,Object> obj(EObject x){if(x==null)return null;return m("tipo",x.eClass().getName(),"nombre",name(x),"proxy",x.eIsProxy(),"archivo",x.eResource()==null?null:x.eResource().getURI().lastSegment());}
 static Object value(Object v){ if(v instanceof EObject e)return obj(e);if(v instanceof Iterable<?> l){List<Object>a=new ArrayList<>();for(Object x:l)a.add(value(x));return a;}return v==null?null:String.valueOf(v); }
 static Object prop(EObject x,String field){try{var f=x.eClass().getEStructuralFeature(field);if(f==null)return "NO_EXISTE";return value(x.eGet(f,true));}catch(Exception e){return "ERROR:"+e.getClass().getSimpleName();}}
 static Map<String,Object> position(EObject x){INode n=NodeModelUtils.findActualNodeFor(x);if(n==null)return null;var lc=NodeModelUtils.getLineAndColumn(n.getRootNode(),n.getOffset());return m("linea",lc.getLine(),"columna",lc.getColumn(),"offset",n.getOffset());}
 void load(Path f,boolean input){Resource r=getResourceSet().getResource(URI.createURI(f.toAbsolutePath().toUri().toASCIIString()),true);addResourceToIndex(r);if(input)addInputResource(r);}
 public static void main(String[]a)throws Exception{
  EPackage.Registry.INSTANCE.put(SysMLPackage.eNS_URI,SysMLPackage.eINSTANCE);KerMLStandaloneSetup.doSetup();var injector=new SysMLStandaloneSetup().createInjectorAndDoEMFRegistration();var p=new Inspector();Path lib=Paths.get(a[0]);try(var walk=Files.walk(lib)){for(Path f:walk.filter(Files::isRegularFile).filter(x->x.toString().endsWith(".kerml")||x.toString().endsWith(".sysml")).sorted().toList())p.load(f,false);}
  for(int i=1;i<a.length;i++)p.load(Paths.get(a[i]),true);
  List<Object> diagnostics=new ArrayList<>(), items=new ArrayList<>();var validator=injector.getInstance(IResourceValidator.class);
  for(Resource r:p.getInputResources()){
    for(Issue d:validator.validate(r,CheckMode.ALL,CancelIndicator.NullImpl))diagnostics.add(m("archivo",r.getURI().lastSegment(),"severidad",d.getSeverity().toString(),"codigo",d.getCode(),"mensaje",d.getMessage(),"linea",d.getLineNumber(),"columna",d.getColumn()));
    var it=r.getAllContents();while(it.hasNext()){
      EObject x=it.next(); if(!(x instanceof Element e))continue;
      String t=x.eClass().getName();boolean relevant=e.getDeclaredName()!=null || x instanceof SatisfyRequirementUsage || x instanceof RequirementVerificationMembership || x instanceof ConnectionUsage;
      if(!relevant)continue;
      Map<String,Object> data=m("tipo",t,"nombre",e.getDeclaredName(),"cualificado",name(x),"archivo",r.getURI().lastSegment(),"posicion",position(x),"contenedor",obj(x.eContainer()));
      for(String f:List.of("owner","type","source","target","endFeature","relatedElement","ownedMember","ownedFeature")) { Object v=prop(x,f);if(!"NO_EXISTE".equals(v))data.put(f,v); }
      if(x instanceof SatisfyRequirementUsage s){data.put("requisito_satisfecho",obj(s.getSatisfiedRequirement()));data.put("satisfactor",obj(s.getSatisfyingFeature()));}
      if(x instanceof RequirementVerificationMembership v){data.put("requisito_verificado",obj(v.getVerifiedRequirement()));EObject owner=x.eContainer();while(owner!=null && !(owner instanceof VerificationCaseUsage))owner=owner.eContainer();data.put("caso_verificacion",obj(owner));}
      items.add(data);
    }
  }
  System.out.println("RESULT="+new GsonBuilder().serializeNulls().disableHtmlEscaping().create().toJson(m("diagnosticos",diagnostics,"elementos",items)));
 }
}
