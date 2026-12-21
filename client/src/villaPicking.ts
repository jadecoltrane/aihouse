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

/**
 * 拾取 BVH（Jade 2026-12-21：双击进中景特别卡）：家具/庭院/
 * 墙体合批单个 3–4 万面、包围球整栋罩住，THREE 的逐面
 * raycast 每次点击要扫二十多万面，桌面实测一次拾取
 * 40ms 上下、手机更慢，双击两下就卡出连点误判。大网格
 * （>1500 面）建一棵本地空间 BVH（中点切分、叶 ≤12 面），
 * 查询只测射线穿过的叶，实测同批点 43ms→3ms、命中一致。
 * 建树分帧预热（warmPicking，场景停稳时每帧一小片、先大
 * 后小），没建好的网格先走旧逐面路径，建好自动切换；
 * 不加代理网格、不加绘制。语义与 Mesh.raycast 对齐：
 * 材质面朝向（按组取材质）、drawRange（墙体合批靠它藏
 * 装饰）、镜像变换翻面、near/far 都照旧；只返回最近的
 * 「可接受」命中（accept 谓词即 hitAt 原来的材质过滤），
 * 玻璃后面那一下不会被最近命中挡掉。
 */
type BvhNode={min:number[];max:number[];left:number;right:number;start:number;count:number};
type Bvh={nodes:BvhNode[];order:Uint32Array};
const BVH_MIN_TRIS=1500;
function triCountOf(mesh:THREE.Mesh){
  const g=mesh.geometry;
  return ((g.index?g.index.count:g.attributes.position!.count)/3)|0;
}
function buildBvh(mesh:THREE.Mesh):Bvh{
  const g=mesh.geometry,pos=g.attributes.position!,index=g.index;
  const tris=triCountOf(mesh);
  const bounds=new Float32Array(tris*6),cent=new Float32Array(tris*3);
  for(let t=0;t<tris;t++){
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for(let k=0;k<3;k++){
      const i=index?index.getX(t*3+k):t*3+k;
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if(x<minX)minX=x;if(x>maxX)maxX=x;
      if(y<minY)minY=y;if(y>maxY)maxY=y;
      if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;
    }
    bounds.set([minX,minY,minZ,maxX,maxY,maxZ],t*6);
    cent.set([(minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2],t*3);
  }
  const order=new Uint32Array(tris);
  for(let i=0;i<tris;i++)order[i]=i;
  const nodes:BvhNode[]=[];
  const build=(start:number,end:number,depth:number):number=>{
    const node:BvhNode={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],
      left:-1,right:-1,start,count:end-start};
    const cmin=[Infinity,Infinity,Infinity],cmax=[-Infinity,-Infinity,-Infinity];
    for(let i=start;i<end;i++){
      const t=order[i]!;
      for(let k=0;k<3;k++){
        if(bounds[t*6+k]!<node.min[k]!)node.min[k]=bounds[t*6+k]!;
        if(bounds[t*6+3+k]!>node.max[k]!)node.max[k]=bounds[t*6+3+k]!;
        if(cent[t*3+k]!<cmin[k]!)cmin[k]=cent[t*3+k]!;
        if(cent[t*3+k]!>cmax[k]!)cmax[k]=cent[t*3+k]!;
      }
    }
    const id=nodes.length;nodes.push(node);
    if(end-start<=12||depth>=24)return id;
    let axis=0;
    for(let k=1;k<3;k++)if(cmax[k]!-cmin[k]!>cmax[axis]!-cmin[axis]!)axis=k;
    if(cmax[axis]!-cmin[axis]!<1e-9)return id;
    const mid=(cmin[axis]!+cmax[axis]!)/2;
    let lo=start,hi=end-1;
    while(lo<=hi){
      while(lo<=hi&&cent[order[lo]!*3+axis]!<mid)lo++;
      while(lo<=hi&&cent[order[hi]!*3+axis]!>=mid)hi--;
      if(lo<hi){const tmp=order[lo]!;order[lo]=order[hi]!;order[hi]=tmp;lo++;hi--;}
    }
    if(lo===start||lo===end)return id;
    node.left=build(start,lo,depth+1);
    node.right=build(lo,end,depth+1);
    node.count=0;
    return id;
  };
  build(0,tris,0);
  return {nodes,order};
}
const _inv=new THREE.Matrix4(),_localRay=new THREE.Ray();
const _va=new THREE.Vector3(),_vb=new THREE.Vector3(),_vc=new THREE.Vector3(),_hp=new THREE.Vector3();
function materialIndexOf(mesh:THREE.Mesh,faceIndex:number):number{
  const groups=mesh.geometry.groups;
  if(!Array.isArray(mesh.material)||!groups.length)return 0;
  const start=faceIndex*3;
  for(const group of groups){
    if(start>=group.start&&start<group.start+group.count)return group.materialIndex??0;
  }
  return 0;
}
function raycastBvh(mesh:THREE.Mesh,bvh:Bvh,ray:THREE.Raycaster,
  accept:(hit:THREE.Intersection)=>boolean):THREE.Intersection|null{
  const g=mesh.geometry,pos=g.attributes.position!,index=g.index;
  _inv.copy(mesh.matrixWorld).invert();
  _localRay.copy(ray.ray).applyMatrix4(_inv);
  // 本地 t 换算世界距离的下界因子：最小轴缩放（墙体压矮
  // scale.y<1 时本地 t 比世界距离大，剪枝必须乘它才不误剪）。
  const e=mesh.matrixWorld.elements;
  const sMin=Math.min(
    Math.hypot(e[0]!,e[1]!,e[2]!),Math.hypot(e[4]!,e[5]!,e[6]!),Math.hypot(e[8]!,e[9]!,e[10]!));
  const range=g.drawRange;
  const rangeStart=range.start,rangeEnd=range.start+range.count;
  const o=_localRay.origin,d=_localRay.direction;
  const oo=[o.x,o.y,o.z],dd=[d.x,d.y,d.z];
  let best:THREE.Intersection|null=null,bestDist=ray.far;
  const stack=[0];
  while(stack.length){
    const node=bvh.nodes[stack.pop()!]!;
    let tmin=0,tmax=Infinity,ok=true;
    for(let k=0;k<3;k++){
      if(Math.abs(dd[k]!)<1e-12){
        if(oo[k]!<node.min[k]!||oo[k]!>node.max[k]!){ok=false;break;}
      }else{
        let t1=(node.min[k]!-oo[k]!)/dd[k]!,t2=(node.max[k]!-oo[k]!)/dd[k]!;
        if(t1>t2){const t=t1;t1=t2;t2=t;}
        if(t1>tmin)tmin=t1;
        if(t2<tmax)tmax=t2;
        if(tmin>tmax){ok=false;break;}
      }
    }
    if(!ok||tmin*sMin>bestDist)continue;
    if(node.count>0){
      for(let i=node.start;i<node.start+node.count;i++){
        const t=bvh.order[i]!;
        if(t*3<rangeStart||t*3>=rangeEnd)continue;
        const materialIndex=materialIndexOf(mesh,t);
        const material=Array.isArray(mesh.material)?mesh.material[materialIndex]:mesh.material;
        if(!material)continue;
        const i0=index?index.getX(t*3):t*3,i1=index?index.getX(t*3+1):t*3+1,i2=index?index.getX(t*3+2):t*3+2;
        _va.set(pos.getX(i0),pos.getY(i0),pos.getZ(i0));
        _vb.set(pos.getX(i1),pos.getY(i1),pos.getZ(i1));
        _vc.set(pos.getX(i2),pos.getY(i2),pos.getZ(i2));
        // 与 THREE checkIntersection 同：BackSide 交换绕序
        // 并剔背面，FrontSide 剔背面，DoubleSide 双面都收。
        const hitLocal=material.side===THREE.BackSide
          ? _localRay.intersectTriangle(_vc,_vb,_va,true,_hp)
          : _localRay.intersectTriangle(_va,_vb,_vc,material.side===THREE.FrontSide,_hp);
        if(!hitLocal)continue;
        const point=_hp.clone().applyMatrix4(mesh.matrixWorld);
        const distance=ray.ray.origin.distanceTo(point);
        if(distance<ray.near||distance>=bestDist)continue;
        const hit={distance,point,object:mesh,faceIndex:t,
          face:{a:i0,b:i1,c:i2,normal:new THREE.Vector3(),materialIndex},
          uv:undefined} as unknown as THREE.Intersection;
        if(!accept(hit))continue;
        best=hit;bestDist=distance;
      }
    }else{
      stack.push(node.left,node.right);
    }
  }
  return best;
}

export function createVillaPicking({wrap,canvas,root,groups,camera,onAction,pickResident}:{wrap:HTMLElement;canvas:HTMLCanvasElement;root:THREE.Group;groups:Record<string,THREE.Group>;camera:THREE.PerspectiveCamera;onAction:(action:SceneAction)=>void;pickResident?:(ray:THREE.Raycaster,distance:number)=>SceneAction|undefined}){
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),projected=new THREE.Vector3();
  const meshes:THREE.Mesh[]=[];
  // Only actual rendered geometry participates. No proxy meshes or extra draw calls.
  root.traverse(o=>{if(o instanceof THREE.Mesh && !o.userData.skipVillaPicking)meshes.push(o);});
  // 大网格 BVH 分帧预热：先大后小，每帧一小片（warmPicking
  // 由场景停稳时调用），没建好的先走旧逐面 raycast。
  const bvhs=new Map<THREE.Mesh,Bvh>();
  const warmQueue=meshes
    .filter(m=>!(m instanceof THREE.InstancedMesh)&&triCountOf(m)>BVH_MIN_TRIS)
    .sort((a,b)=>triCountOf(b)-triCountOf(a));
  function warmPicking(budgetMs=6){
    const deadline=performance.now()+budgetMs;
    while(warmQueue.length){
      const mesh=warmQueue.shift()!;
      bvhs.set(mesh,buildBvh(mesh));
      if(performance.now()>=deadline)break;
    }
    return warmQueue.length===0;
  }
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
    // Some merged wall batches hide linked decoration by draw range. Three's
    // raycast honors drawRange; still reject objects hidden by ancestor.
    const accept=(hit:THREE.Intersection)=>{
      const mesh=hit.object as THREE.Mesh,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const mat=materials[hit.face?.materialIndex??0];
      if(!mat||!mat.visible||mat.opacity<=0)return false;
      if(mat.transparent&&mat.opacity<.4&&!(exterior&&entrySurface(hit)))return false;
      return true;
    };
    let best:THREE.Intersection|null=null;
    const tmp:THREE.Intersection[]=[];
    for(const mesh of meshes){
      if(!visible(mesh))continue;
      // 包围球先筛：球都碰不到的网格不进逐面/BVH 查询。
      if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
      _hp.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
      const e=mesh.matrixWorld.elements;
      const radius=mesh.geometry.boundingSphere!.radius*Math.max(
        Math.hypot(e[0]!,e[1]!,e[2]!),Math.hypot(e[4]!,e[5]!,e[6]!),Math.hypot(e[8]!,e[9]!,e[10]!));
      if(ray.ray.distanceSqToPoint(_hp)>radius*radius)continue;
      if(best&&ray.ray.origin.distanceTo(_hp)-radius>best.distance)continue;
      const bvh=bvhs.get(mesh);
      if(bvh){
        const hit=raycastBvh(mesh,bvh,ray,accept);
        if(hit&&(!best||hit.distance<best.distance))best=hit;
      }else{
        tmp.length=0;
        mesh.raycast(ray,tmp);
        for(const hit of tmp){
          if((!best||hit.distance<best.distance)&&accept(hit))best=hit;
        }
      }
    }
    return best;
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
  return {update,pick,hide,warmPicking,dispose(){markers.forEach(m=>m.node.remove());bvhs.clear();warmQueue.length=0;}};
}
