import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y,LAYOUT} from "../client/src/house/villaConfig.ts";
import {ATTIC_BATH_LAYOUT as bath,ATTIC_BATH_CONTACTS as contacts} from "../client/src/house/atticBathLayout.ts";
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
 assert(b.min.x>=1.77&&b.max.x<=3.52501&&b.min.z>=-2.785&&b.max.z<=-.845,"bath objects align with wet flooring");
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
assert(pane.material.transparent&&pane.material.forceSinglePass&&pane.material.opacity===.44);
assert(pane.material.userData.atticScreenLight,"privacy glass has separate night correction");
const shader={...T.ShaderLib.standard,uniforms:{}};
pane.material.onBeforeCompile(shader,{});
assert(shader.fragmentShader.includes("atticScreenNight")&&shader.fragmentShader.includes("vec3 pearl="));
const privacy=bounds("attic_bath_privacy_screen"),sink=bounds("attic_bath_washbasin"),rack=bounds("attic_bath_towel_rack"),tub=bounds("attic_bubble_tub");
assert(privacy.min.x>=1.77&&privacy.max.x<1.85&&pane.material.normalMap,"single sheet with subtle flutes, along left edge");
assert(Math.abs(sink.max.x-3.525)<1e-5&&Math.abs(rack.max.x-3.525)<1e-5,"sink and towel fittings snug against the actual east wall");
assert(rack.min.x-tub.max.x>.35&&!rack.intersectsBox(sink),"towel rack independent of tub and sink");
const faucet=get("attic_tub_faucet_deck").getWorldPosition(new T.Vector3());
assert(Math.abs(faucet.z-bath.tub.z)<1e-5&&faucet.x>bath.tub.x+.46,"end-rim centered faucet");
const mat=bounds("attic_cloud_bath_mat");
assert(mat.max.x<sink.min.x&&mat.min.z>tub.max.z&&Math.abs((mat.min.x+mat.max.x)*.5-bath.tub.x)<.035,"mat centered in front of the tub, not below furniture");
const hitBody=(name,point,direction=new T.Vector3(0,-1,0))=>{
 const xyz=new T.Vector3(point.x,point.y,point.z);
 const r=new T.Raycaster(xyz.clone().addScaledVector(direction,-.035),direction);
 const hit=r.intersectObject(get(name))[0];return hit&&hit.point.distanceTo(xyz);
};
const bottom=bounds("attic_tub_contact_floor");
for(const point of [contacts.tubHipSupport,contacts.tubFeetSupport]){
 const dx=(point.x-bath.tub.x)/((bottom.max.x-bottom.min.x)/2),dz=(point.z-bath.tub.z)/((bottom.max.z-bottom.min.z)/2);
 assert(dx*dx+dz*dz<1&&Math.abs(point.y-bottom.max.y)<1e-5,"hips and feet stand on the rendered enamel bowl floor");
}
const hand=hitBody("attic_tub_rolled_enamel",contacts.tubHandOnRim);
assert(typeof hand==="number"&&hand<.02,"hand anchor aligns with the existing rim");
assert(contacts.tubApproach.x>=mat.min.x&&contacts.tubApproach.x<=mat.max.x&&contacts.tubApproach.z>=mat.min.z&&contacts.tubApproach.z<=mat.max.z);

assert(get("attic_bath_arched_mirror")&&get("attic_bath_candle")&&get("attic_bath_salts"));
const hit=(f,x,z)=>Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.z0-z,0,z-f.z1))<.24;
for(const trail of [
 [[.90,-1.30],[.90,-.61],[1.875,-.54],[2.26,-1.19],[2.55,-1.44],[contacts.washApproach.x,contacts.washApproach.z]],
 [[.90,-1.30],[.90,-.61],[1.875,-.54],[2.26,-1.19],[2.51,-1.49],[contacts.tubApproach.x,contacts.tubApproach.z]],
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
