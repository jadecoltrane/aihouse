import * as THREE from "three";
import type {SceneAction} from "./villaInteraction";
import type {FloorView} from "./houseConfig";
import {FLOOR_Y} from "./house/villaConfig";
import {SALON_DINING} from "./house/salonDining";

type Entry = {action:"journal"|"projects"|"meeting";label:string;point:THREE.Vector3;group:string;radius:number};
const entries:Entry[]=[
  {action:"journal",label:"别墅手账",point:new THREE.Vector3(.931,FLOOR_Y.f1+.326,-.039),group:"furn_1f",radius:24},
  {action:"projects",label:"餐桌议事",point:new THREE.Vector3(SALON_DINING.table.x,FLOOR_Y.f1+SALON_DINING.table.top+.02,SALON_DINING.table.z),group:"furn_1f",radius:25},
  {action:"meeting",label:"庭院开会",point:new THREE.Vector3(1.9,.07,5.4),group:"courtyard",radius:23},
];
const visible=(o:THREE.Object3D)=>{for(let p:THREE.Object3D|null=o;p;p=p.parent)if(!p.visible)return false;return true;};
const floorName=(o:THREE.Object3D):"f1"|"f2"|"f3"|null=>{
  for(let p:THREE.Object3D|null=o;p;p=p.parent){
    const m=p.name.match(/(?:^|_)([123])f(?:_|$)/);if(m)return ("f"+m[1]) as "f1"|"f2"|"f3";
    const slab=p.name.match(/^slab_([123])f$/);if(slab)return ("f"+slab[1]) as "f1"|"f2"|"f3";
    if(p.name==="roof_main"||p.name==="roof_tea")return p.name==="roof_main"?"f3":"f1";
  }
  return null;
};
const inYard=(p:THREE.Vector3)=>p.y<1.25&&p.x>=-6.45&&p.x<=5.35&&p.z>=-6.85&&p.z<=7.15&&
  (p.x< -3.75||p.x>3.75||p.z>3.05||p.z< -5.3||(p.x<-.15&&p.z< -3.05));
export function createVillaPicking({wrap,canvas,root,groups,camera,onAction}:{wrap:HTMLElement;canvas:HTMLCanvasElement;root:THREE.Group;groups:Record<string,THREE.Group>;camera:THREE.PerspectiveCamera;onAction:(action:SceneAction)=>void}){
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),projected=new THREE.Vector3();
  const meshes:THREE.Mesh[]=[];
  // Only actual rendered geometry participates. No proxy meshes or extra draw calls.
  root.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o);});
  const markers=entries.map(entry=>{
    const node=document.createElement("button");node.type="button";node.className="villa-hotspot";node.title=entry.label;node.setAttribute("aria-label",entry.label);node.hidden=true;
    node.addEventListener("click",()=>onAction(entry.action));wrap.appendChild(node);
    return {entry,node,x:0,y:0,depth:0,shown:false};
  });
  function hitAt(x:number,y:number){
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
    ndc.set((x/rect.width)*2-1,1-(y/rect.height)*2);
    ray.setFromCamera(ndc,camera);
    const hits=ray.intersectObjects(meshes.filter(visible),false);
    for(const hit of hits){
      const mesh=hit.object as THREE.Mesh,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const mat=materials[hit.face?.materialIndex??0];
      if(!mat||!mat.visible||(mat.transparent&&mat.opacity<.4))continue;
      // Some merged wall batches hide linked decoration by draw range. Three's
      // raycast honors drawRange; still reject objects hidden by ancestor.
      return hit;
    }
    return null;
  }
  function update(view:FloorView,pure:boolean){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    root.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    for(const m of markers){
      const {entry,node}=m;
      const group=groups[entry.group];
      let shown=!pure&&!!group&&visible(group)&&(entry.action==="meeting"||view!=="show");
      projected.copy(entry.point).project(camera);
      m.x=(projected.x+1)*rect.width/2;m.y=(1-projected.y)*rect.height/2;
      m.depth=camera.position.distanceTo(entry.point);
      shown=shown&&projected.z>=-1&&projected.z<=1&&Math.abs(projected.x)<1&&Math.abs(projected.y)<1;
      if(shown){
        const hit=hitAt(m.x,m.y);
        // Hide behind roofs/walls/floors; tolerate the tabletop and its props.
        shown=!!hit&&hit.distance>=m.depth-(entry.action==="meeting"?.38:.30);
      }
      m.shown=shown;node.hidden=!shown;
      if(shown)node.style.transform="translate("+m.x+"px,"+m.y+"px) translate(-50%,-50%)";
    }
  }
  function pick(clientX:number,clientY:number,view:FloorView):SceneAction|null{
    const rect=canvas.getBoundingClientRect(),x=clientX-rect.left,y=clientY-rect.top;
    if(x<0||y<0||x>rect.width||y>rect.height)return null;
    update(view,false);
    const hit=hitAt(x,y);
    // Priority is small book > dining table > courtyard > floor, not nearest
    // arbitrary mesh. A nearer wall/floor still blocks an expanded target.
    for(const m of markers){
      if(m.shown&&Math.hypot(x-m.x,y-m.y)<=m.entry.radius&&(!hit||hit.distance>=m.depth-.65))return m.entry.action;
    }
    if(!hit)return null;
    const p=hit.point;
    if(groups.furn_1f&&visible(groups.furn_1f)&&view!=="show"){
      if(Math.abs(p.x-.931)<.22&&Math.abs(p.z+.039)<.18&&Math.abs(p.y-(FLOOR_Y.f1+.32))<.16)return "journal";
      if(Math.abs(p.x-SALON_DINING.table.x)<.53&&Math.abs(p.z-SALON_DINING.table.z)<.80&&p.y>FLOOR_Y.f1+.32&&p.y<FLOOR_Y.f1+.75)return "projects";
    }
    if(groups.courtyard&&visible(groups.courtyard)&&inYard(p))return "meeting";
    return floorName(hit.object);
  }
  function hide(){for(const m of markers){m.node.hidden=true;m.shown=false;}}
  return {update,pick,hide,dispose(){markers.forEach(m=>m.node.remove());}};
}
