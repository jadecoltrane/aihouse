import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { createMaterials } from "../client/src/house/materials.ts";
import { buildShell } from "../client/src/house/shell.ts";
import { buildRoof } from "../client/src/house/roof.ts";
import { buildVilla } from "../client/src/house/index.ts";
const m=createMaterials(2),s=buildShell(m),roof=buildRoof(m),solid=[];
for(const [name,g] of Object.entries({...s,...roof})){
  if(!/^(wall|roof|slab)_/.test(name))continue;
  g.updateWorldMatrix(true,true);
  g.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!o.material.transparent)solid.push(o);});
}
const beam=([x,y,z],dir,far=.5)=>new T.Raycaster(
 new T.Vector3(x,y,z),new T.Vector3(...dir).normalize(),0,far).intersectObjects(solid,false);
const at=(x,dx,zs,ys)=>{for(const z of zs)for(const y of ys)
 assert(beam([x,y,z],[dx,0,0]).length,"opaque X direction joint at "+[x,y,z]);};
const from=(z,dz,xs,ys)=>{for(const x of xs)for(const y of ys)
 assert(beam([x,y,z],[0,0,dz]).length,"opaque Z direction joint at "+[x,y,z]);};
at(3.95,-1,[-3.01,-2.984,-2.975,-2.969,-2.94],[.75,1.26,2.11,2.72,2.93,2.979]);
at(3.95,-1,[-5.22,-5.18,-5.14,-5.10,-5.077],[.75,1.60,2.89,2.972]);
at(-.36,1,[-5.22,-5.18,-5.14,-5.10,-5.077],[.75,1.61,2.90,2.971]);
at(-3.96,1,[-2.78,-2.32,-1.71,-.89,-.42,.1,.36],[2.959,2.974,2.993,3.01,3.049]);
at(3.95,-1,[-2.94,-2.42,-1.37,0,1.9,2.70,2.91],[2.94,2.977,3.01,3.04]);
from(-3.31,1,[-3.62,-3.16,-2.54,-1.81,-.55,.41,1.42,2.94,3.59],[2.941,2.977,3.018,3.039]);
from(3.31,-1,[-1.17,-.72,.12,.63,1.37,2.15,2.91,3.59],[2.94,2.982,3.016,3.042]);
from(-3.29,1,[.016,.035,.060,.070,.077,.088],[5.47,5.483,5.502,5.524,5.545]);
from(3.31,-1,[.11,.31,.91,1.36,1.86,2.61,3.12,3.61],[5.45,5.51,5.543,5.565,5.61]);
const belt=s.slab_2f.getObjectByName("west_limestone_belt");
assert(belt && !belt.castShadow);
for(const z of [-2.92,-1.70,-.23,.24]){
  const hit=new T.Raycaster(new T.Vector3(-3.94,3.014,z),new T.Vector3(1,0,0),0,.35).intersectObject(belt,false)[0];
  assert(hit && hit.point.x<=-3.748,"visible face is outside and renderable");
}
const end=new T.Raycaster(new T.Vector3(-3.94,3.014,.46),new T.Vector3(1,0,0),0,.35).intersectObject(belt,false)[0];
assert(end&&end.point.x>-3.72,"tapered terrace end no longer has a projecting square corner");
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
for(const mode of ["show","open","show"]){v.setView(mode);v.advanceView(performance.now()+1200);}
assert(v.groups.wall_2f_w.scale.y===1&&v.groups.wall_2f_w.visible,"cutaway returns to full height");
assert(v.stats().triangles<=300000&&v.stats().drawCalls<=150);
v.dispose();
console.log("Facade joints: all four slab bands and tea returns sampled; the north roof bond closes the transition.");
