import * as THREE from "three";
import { FLOOR_Y } from "./villaConfig";
import type { VillaWalkGeometry, WalkFloor, WalkPolygon, WalkBlocker } from "./villaWalkRoute";

const ys={1:FLOOR_Y.f1,2:FLOOR_Y.f2,3:FLOOR_Y.f3} as const;
const floors=[1,2,3] as const;
const EPS=.0001;
const FLOOR_SURFACE_EPS=.022;
const SOLE_PASS=.042;
const CAPTURE_HEAD=1.40;
type Vertex={x:number;y:number;z:number};
const extend=(p:Vertex,q:Vertex,t:number):Vertex=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});
function clipY(vertices: readonly Vertex[], y:number, above:boolean) {
  const clipped:Vertex[]=[];
  const accept=(p:Vertex)=>above ? p.y>=y : p.y<=y;
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i]!,b=vertices[(i+1)%vertices.length]!,aa=accept(a),bb=accept(b);
    if(aa)clipped.push(a);
    if(aa!==bb)clipped.push(extend(a,b,(y-a.y)/(b.y-a.y)));
  }
  return clipped;
}
const projection=(p: readonly Vertex[])=>p.map(({x,z})=>({x,z}));
function projectedArea(p: WalkPolygon) {
  let area=0;
  for(let i=0;i<p.length;i++){
    const a=p[i]!,b=p[(i+1)%p.length]!; area += a.x*b.z-b.x*a.z;
  }
  return Math.abs(area)*.5;
}
const include=(name:string)=>/^(slab_|wall_|part_|furn_|elevator_(?:f[123]|shaft)|roof_)/.test(name);
function loadMeshes(groups:Record<string,THREE.Group>, root:THREE.Group) {
  const result=new Map<THREE.Mesh,{sup:WalkFloor|null}>();
  for (const [name,group] of Object.entries(groups)) {
    if(!include(name)&&name!=="courtyard")continue;
    group.updateWorldMatrix(true,true);
    const m=name.match(/^slab_([123])f$/), f=m?Number(m[1]) as WalkFloor:null;
    group.traverse(o=>{
      if(o instanceof THREE.Mesh && !o.userData.nonPhysicalWalk){
        const current=result.get(o);
        if(!current||f!=null)result.set(o,{sup:f});
      }
    });
  }
  // The optimized renderer hoists opaque walls into sibling batches. Their
  // position attribute retains the full upright geometry, even after visual
  // reindexing for a cutaway; capture those triangles in authored order.
  root.updateWorldMatrix(true,true);
  for(const o of root.children) if(o instanceof THREE.Mesh&&o.name==="wall_batch")result.set(o,{sup:null});
  return result;
}
const v=new THREE.Vector3(), M=new THREE.Matrix4(), I=new THREE.Matrix4();
function eachTriangle(mesh:THREE.Mesh, fn:(vertices: readonly Vertex[])=>void) {
  const g=mesh.geometry as THREE.BufferGeometry, pos=g.attributes.position;
  if(!pos)return;
  const indices=mesh.name==="wall_batch"?null:g.index;
  const n=indices?.count??pos.count, instances=mesh instanceof THREE.InstancedMesh?mesh.count:1;
  // Deliberately ignore drawRange, visibility, cutaways and opacity. A translucent
  // closed door is still a real obstacle, even while a wall is hidden for the view.
  for(let j=0;j<instances;j++){
    if(mesh instanceof THREE.InstancedMesh){mesh.getMatrixAt(j,I);M.multiplyMatrices(mesh.matrixWorld,I);}
    else M.copy(mesh.matrixWorld);
    const points:Vertex[]=Array.from({length:pos.count},(_,i)=>{
      v.fromBufferAttribute(pos,i).applyMatrix4(M);return {x:v.x,y:v.y,z:v.z};
    });
    for(let i=0;i+2<n;i+=3)fn([points[indices?.getX(i)??i]!,points[indices?.getX(i+1)??i+1]!,points[indices?.getX(i+2)??i+2]!]);
  }
}
function dedupe(a: readonly Vertex[]) {
  const keep:Vertex[]=[];
  for(const p of a)if(!keep.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<EPS))keep.push(p);
  return keep;
}

/**
 * Take a snapshot before the cutaway controller changes wall transforms.
 * This intentionally includes full-height opaque and transparent obstacles.
 * Rebuild on furniture/layout changes; animation poses need runtime clearance.
 * No floor 0 or water is auto-inferred; explicit exterior ground and physical
 * thresholds can be added when the corresponding locomotion is authored.
 */
export function captureVillaWalkGeometry(root:THREE.Group, groups: Record<string,THREE.Group>): VillaWalkGeometry {
  const result={1:{support:[] as WalkPolygon[],blockers:[] as WalkBlocker[]},2:{support:[] as WalkPolygon[],blockers:[] as WalkBlocker[]},3:{support:[] as WalkPolygon[],blockers:[] as WalkBlocker[]}};
  for(const [mesh,{sup}] of loadMeshes(groups,root)){
    eachTriangle(mesh, v=>{
      if(v.every(p=>p.x< -3.7)||v.every(p=>p.x>3.7)||v.every(p=>p.z< -5.2)||v.every(p=>p.z>3.8))return;
      const lo=Math.min(...v.map(p=>p.y)),hi=Math.max(...v.map(p=>p.y));
      if(sup!=null&&Math.max(Math.abs(lo-ys[sup]),Math.abs(hi-ys[sup]))<=FLOOR_SURFACE_EPS){
        const poly=projection(v);
        if(projectedArea(poly)>EPS)result[sup].support.push(poly);
      }
      for(const f of floors){
        const y=ys[f];
        if(hi<=y+SOLE_PASS||lo>=y+CAPTURE_HEAD) continue;
        const clipped=clipY(clipY(v,y+SOLE_PASS,true),y+CAPTURE_HEAD,false);
        if(clipped.length<2)continue;
        const poly=projection(dedupe(clipped));
        if(poly.length<2)continue;
        result[f].blockers.push({minY:Math.max(lo-y,SOLE_PASS),maxY:Math.min(hi-y,CAPTURE_HEAD),polygon:poly});
      }
    });
  }
  return result;
}
