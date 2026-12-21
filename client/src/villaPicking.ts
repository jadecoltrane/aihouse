import { FIRST_FLOOR_PLAN } from "./house/firstFloorLayout";
import { LIVING_JOURNAL_POINT as journal } from "./house/furnitureConfig";
import * as THREE from "three";
import type { SceneAction } from "./villaInteraction";
import type { FloorView } from "./houseConfig";
import { FLOOR_Y, LAYOUT } from "./house/villaConfig";
import { SALON_DINING } from "./house/salonDining";

const dining=FIRST_FLOOR_PLAN.dining;
type Entry = {action:"journal"|"projects";label:string;point:THREE.Vector3;group:string;radius:number};
const entries:Entry[]=[
  {action:"journal",label:"打开工作台",point:new THREE.Vector3(journal.x,journal.y,journal.z),group:"furn_1f",radius:24},
  {action:"projects",label:"打开工作台（餐桌）",point:new THREE.Vector3(dining.x,FLOOR_Y.f1+SALON_DINING.table.top+.02,dining.z),group:"furn_1f",radius:25},
];
/**
 * 命中物祖先链没有楼层命名时的兜底（居民模型、无名家具/装饰）：
 * 落点在主楼或茶室平面内就按高度归层，免得点在某层的人/物上被
 * 当成「房子外边」，双击该层跳不过去。平面外（庭院/海边/天空）
 * 仍返回 null，走双击空白退一层那一路。
 */
const floorByPoint=(p:THREE.Vector3):"f1"|"f2"|"f3"|null=>{
  const inRect=(r:{x0:number;x1:number;z0:number;z1:number})=>p.x>=r.x0&&p.x<=r.x1&&p.z>=r.z0&&p.z<=r.z1;
  if(inRect(LAYOUT.tea))return p.y<FLOOR_Y.f2?"f1":null;
  if(!inRect(LAYOUT.main))return null;
  if(p.y<FLOOR_Y.f2)return "f1";
  if(p.y<FLOOR_Y.f3)return "f2";
  return "f3";
};
const visible=(o:THREE.Object3D)=>{for(let p:THREE.Object3D|null=o;p;p=p.parent)if(!p.visible)return false;return true;};
const floorName=(o:THREE.Object3D):"f1"|"f2"|"f3"|null=>{
  for(let p:THREE.Object3D|null=o;p;p=p.parent){
    const m=p.name.match(/(?:^|_)([123])f(?:_|$)/);if(m)return ("f"+m[1]) as "f1"|"f2"|"f3";
    const slab=p.name.match(/^slab_([123])f$/);if(slab)return ("f"+slab[1]) as "f1"|"f2"|"f3";
    if(p.name==="roof_main"||p.name==="roof_tea")return p.name==="roof_main"?"f3":"f1";
  }
  return null;
};
export function createVillaPicking({wrap,canvas,root,groups,camera,onAction,pickResident}:{wrap:HTMLElement;canvas:HTMLCanvasElement;root:THREE.Group;groups:Record<string,THREE.Group>;camera:THREE.PerspectiveCamera;onAction:(action:SceneAction)=>void;pickResident?:(ray:THREE.Raycaster,distance:number)=>SceneAction|undefined}){
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),projected=new THREE.Vector3();
  const meshes:THREE.Mesh[]=[];
  // Only actual rendered geometry participates. No proxy meshes or extra draw calls.
  root.traverse(o=>{if(o instanceof THREE.Mesh && !o.userData.skipVillaPicking)meshes.push(o);});
  const markers=entries.map(entry=>{
    const node=document.createElement("button");node.type="button";node.className="villa-hotspot";node.title=entry.label;node.setAttribute("aria-label",entry.label);node.hidden=true;
    node.addEventListener("click",()=>onAction(entry.action));wrap.appendChild(node);
    return {entry,node,x:0,y:0,depth:0,shown:false};
  });
  function entrySurface(hit:THREE.Intersection){
    const obj=hit.object;
    if(obj.name==="wall_batch" || obj.userData.villaEntry || floorName(obj))return true;
    const spans=obj.userData.entryFaces as [number,number][]|undefined;
    const face=hit.faceIndex;
    return face!=null && !!spans?.some(([lo,hi])=>face>=lo && face<hi);
  }
  function hitAt(x:number,y:number,exterior=false){
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
    ndc.set((x/rect.width)*2-1,1-(y/rect.height)*2);
    ray.setFromCamera(ndc,camera);
    const hits=ray.intersectObjects(meshes.filter(visible),false);
    for(const hit of hits){
      const mesh=hit.object as THREE.Mesh,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const mat=materials[hit.face?.materialIndex??0];
      if(!mat||!mat.visible||mat.opacity<=0)continue;
      if(mat.transparent&&mat.opacity<.4&&!(exterior&&entrySurface(hit)))continue;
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
      // 工作台热点只在中景亮：远景双击房子是进屋，近景是聊天，
      // 两层都不该冒出家具热点抢手势（方案 A）。
      let shown=!pure&&!!group&&visible(group)&&view!=="show"&&view!=="coast"&&view!=="focus";
      projected.copy(entry.point).project(camera);
      m.x=(projected.x+1)*rect.width/2;m.y=(1-projected.y)*rect.height/2;
      m.depth=camera.position.distanceTo(entry.point);
      shown=shown&&projected.z>=-1&&projected.z<=1&&Math.abs(projected.x)<1&&Math.abs(projected.y)<1;
      if(shown){
        const hit=hitAt(m.x,m.y);
        // Hide behind roofs/walls/floors; tolerate the tabletop and its props.
        shown=!!hit&&hit.distance>=m.depth-.30;
      }
      m.shown=shown;node.hidden=!shown;
      if(shown)node.style.transform="translate("+m.x+"px,"+m.y+"px) translate(-50%,-50%)";
    }
  }
  function pick(clientX:number,clientY:number,view:FloorView,pure=false):SceneAction|null{
    const rect=canvas.getBoundingClientRect(),x=clientX-rect.left,y=clientY-rect.top;
    if(x<0||y<0||x>rect.width||y>rect.height)return null;
    update(view,pure);
    const exterior=view==="show"||view==="coast";
    const hit=hitAt(x,y,exterior);
    // The router treats all floors as one house in exterior views only.
    if(exterior && hit && entrySurface(hit))return floorName(hit.object) ?? floorByPoint(hit.point) ?? "f1";
    const resident = !pure && pickResident?.(ray, hit?.distance ?? Infinity);
    if (resident) return resident;
    // Priority is small book > dining table > floor, not nearest
    // arbitrary mesh. A nearer wall/floor still blocks an expanded target.
    for(const m of markers){
      if(m.shown&&Math.hypot(x-m.x,y-m.y)<=m.entry.radius&&(!hit||hit.distance>=m.depth-.65))return m.entry.action;
    }
    if(!hit)return null;
    const p=hit.point;
    if(!pure&&groups.furn_1f&&visible(groups.furn_1f)&&view!=="show"&&view!=="coast"&&view!=="focus"){
      if(Math.abs(p.x-journal.x)<.22&&Math.abs(p.z-journal.z)<.18&&Math.abs(p.y-journal.y)<.16)return "journal";
      if(Math.hypot(p.x-dining.x,p.z-dining.z)<.51&&p.y>FLOOR_Y.f1+.32&&p.y<FLOOR_Y.f1+.75)return "projects";
    }
    return floorName(hit.object) ?? floorByPoint(p);
  }
  function hide(){for(const m of markers){m.node.hidden=true;m.shown=false;}}
  return {update,pick,hide,dispose(){markers.forEach(m=>m.node.remove());}};
}
