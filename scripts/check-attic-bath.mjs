import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y,LAYOUT} from "../client/src/house/villaConfig.ts";
import {buildVilla} from "../client/src/house/index.ts";

const attic=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_3f;
attic.updateMatrixWorld(true);
function get(name){const node=attic.getObjectByName(name);assert(node,name);return node;}
const bounds=name=>new T.Box3().setFromObject(get(name),true);
const obstacles=FURNITURE_CATALOG.filter(o=>o.floor===3&&o.blocking);
for(const name of ["attic_bubble_tub","attic_bath_washbasin","attic_bath_towel_rack","attic_bath_privacy_screen"]){
 const node=get(name),b=bounds(name),r=obstacles.find(o=>o.id===name).footprint;
 assert(b.min.x>=r.x0-.00001&&b.max.x<=r.x1+.00001&&b.min.z>=r.z0-.00001&&b.max.z<=r.z1+.00001,
   name+" fits its navigation footprint "+JSON.stringify([b.min.x,b.max.x,b.min.z,b.max.z]));
 assert(b.min.x>=1.77&&b.max.x<=3.48&&b.min.z>=-2.785&&b.max.z<=-.845,"bath objects align with wet flooring");
 node.traverse(o=>{
  assert(!o.isLight,"no new real lights");
  if(!o.isMesh)return;
  const attr=o.geometry.getAttribute("position"),v=new T.Vector3();
  for(let i=0;i<attr.count;i++){
   v.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld);
   assert(v.y>=FLOOR_Y.f3-.00005,"no geometry sinks into the attic floor");
   const roofSlope=(LAYOUT.ridgeY-LAYOUT.eaveY)/(LAYOUT.gable3f.x1-LAYOUT.ridgeX);
   assert(v.y <= LAYOUT.eaveY+(LAYOUT.gable3f.x1-v.x)*roofSlope-.055, name+" clears the roof skin "+v.toArray());
  }
 });
}
for(const old of ["attic_ivory_wardrobe","attic_french_vanity","attic_plant_lift","interior_attic_reading_props","collection_lounge_grok"]){
 assert(!attic.getObjectByName(old)&&!obstacles.some(o=>o.id===old));
}
const pane=get("attic_bath_fluted_translucent_pane");
assert(pane.material.transparent&&pane.material.forceSinglePass&&pane.material.opacity<=.42);
assert(bounds("attic_bath_privacy_screen").min.x>2.5);
assert(get("attic_bath_arched_mirror")&&get("attic_bath_candle")&&get("attic_bath_salts"));
const hit=(f,x,z)=>Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.z0-z,0,z-f.z1))<.24;
for(const trail of [
 [[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,-1.02],[2.18,-1.45],[2.75,-1.46]],
 [[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,-1.02],[2.18,-1.52],[2.41,-1.69]],
]){
 for(let j=1;j<trail.length;j++)for(let k=0;k<=50;k++){
  const t=k/50, a=trail[j-1], b=trail[j], x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
  assert(!hit(LAYOUT.elevator,x,z)||j===1&&z>=-1.31,"lift landing only");
  for(const item of obstacles)assert(!hit(item.footprint,x,z),item.id+" blocks .48H passage "+[x,z]);
 }
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla(),stats=villa.stats();villa.dispose();
assert(stats.drawCalls<=150&&stats.triangles<=300000,JSON.stringify(stats));
console.log("Attic bath: valid footprint/roof clearance, single-pass fluted screen and clear .48H lift/washbasin/bath paths.",stats);
