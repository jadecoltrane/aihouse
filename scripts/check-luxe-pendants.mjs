import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildRoof } from "../client/src/house/roof.ts";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { createMaterials, applyPhaseToMaterials } from "../client/src/house/materials.ts";
import { villaRoomLight } from "../client/src/house/sunlitSky.ts";

const m=createMaterials(2,true);
const floors=Object.values(buildFurniture(m,{fullCollection:true}).groups);
const bounds=o=>new T.Box3().setFromObject(o,true);
const onDesk=[],lamps=new Map();
const root=new T.Group();root.add(...floors);root.updateMatrixWorld(true);
root.traverse(o=>{
  if(o.name.startsWith("room_pendant_"))lamps.set(o.name.slice("room_pendant_".length),o);
  if(o.name==="studio_vintage_desk_lamp")onDesk.push(o);
});
assert.equal(lamps.size,7);
for(const [id,support,minWidth,maxWidth,clear] of [
  ["rose-crystal","slab_2f",.59,.69,1.79],["rose-bouquet","slab_2f",.436,.51,1.85],
  ["princess-bow","slab_3f",.45,.51,1.82],["brass-bud","roof_main",.43,.50,1.80],
  ["crescent","roof_main",.39,.44,1.50],["star","roof_main",.39,.44,1.50],
]){
  const g=lamps.get(id);assert(g,id);
  const b=bounds(g),width=b.max.x-b.min.x;
  assert.equal(g.parent.userData.hideWithWall,support,id);
  assert(width>=minWidth&&width<=maxWidth,id+" shade span "+width);
  assert(b.min.y-g.parent.parent.position.y>=clear,id+" headroom");
  assert(Math.abs(b.max.y-g.getWorldPosition(new T.Vector3()).y)<.001,id+" reaches mounting point");
  let emit=0;
  g.traverse(o=>{
    assert(!o.isLight && !o.castShadow,id);
    if(o.material===m.lampWarm)emit++;
    if(o.isMesh)assert(o.geometry.getAttribute("uv")&&o.geometry.getAttribute("normal"));
  });
  assert(emit>0,id+" phase-linked glow");
}
const roof=buildRoof(m).roof_main;
roof.updateMatrixWorld(true);
for(const [id,z] of [["crescent",-.75],["star",1.15]]){
  const g=lamps.get(id);
  assert.equal(g.position.x,1.875);assert.equal(g.position.z,z);
  assert(g.parent.children.every(o=>o.name.startsWith("room_pendant_")),"no exposed oak trusses");
  const top=g.getWorldPosition(new T.Vector3());
  const hits=new T.Raycaster(new T.Vector3(top.x,7,z),new T.Vector3(0,1,0),0,1.2).intersectObject(roof,true);
  assert(hits[0].object.material===m.roofInner);
  assert(top.y>=hits[0].point.y&&top.y<hits.find(h=>h.object.material===m.roof).point.y,id+" stem reaches lining below tiles");
  const stem=bounds(g.children[0]);
  assert(Math.abs(stem.max.y-top.y)<.0001&&Math.abs(stem.min.y-7.385)<.0001,id+" fixed lower hanger");
}
assert.equal(root.getObjectByName("salon_warm_lamp_shade").material.name,"salon_lace_glow");
assert.equal(root.getObjectsByProperty("name","plaster_ceiling_rose").length,4);
assert.equal(onDesk.length,2);
const top=bounds(root.getObjectByName("studio_writing_surface"));
for(const l of onDesk){
  const b=bounds(l);assert(Math.abs(b.min.y-top.max.y)<.0001,"desk supports lamp");
  assert(b.min.x>top.min.x&&b.max.x<top.max.x&&b.min.z>top.min.z&&b.max.z<top.max.z);
  assert(b.max.y-b.min.y>.33);
  for(const member of ["chii","gpt","gemini","grok"])for(const prefix of ["studio_laptop_","studio_mat_","interior_desk_bits_"])
    assert(!b.intersectsBox(bounds(root.getObjectByName(prefix+member))),prefix+member);
}
applyPhaseToMaterials(m,"day");const day=m.lampWarm.emissiveIntensity;
applyPhaseToMaterials(m,"night");assert(m.lampWarm.emissiveIntensity>day);
for(let i=0;i<6;i++){
  const room=villaRoomLight("night",i);
  assert(room.intensity<6 && room.range<3 && room.intensity>villaRoomLight("dusk",i).intensity);
}
console.log("Couture lights: pendant supports and spans, headroom, desk clearances and six local golden fills OK.");
