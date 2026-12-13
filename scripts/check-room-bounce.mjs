import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {ROOM_POINTS} from "../client/src/house/roomLightBudget.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";
import {villaRoomLight} from "../client/src/house/sunlitSky.ts";
const raw=buildFurniture(createMaterials(2,true),{fullCollection:true}).groups.furn_1f;
raw.updateMatrixWorld(true);
const support="wall_1f_n_w";
for(const tag of ["kitchen_pier_light_0","kitchen_pier_light_3","stove_hood_light"]){
  const lamp=raw.getObjectByName(tag);
  assert(lamp?.isMesh && !lamp.castShadow && !lamp.isLight);
  assert.equal(lamp.userData.mountSupport,support);
  const b=new T.Box3().setFromObject(lamp,true);
  if(tag.startsWith("kitchen"))assert(b.min.x>-.73&&b.max.x< -.4,"clear of both arched windows");
  else assert(Math.abs(b.max.y-1.795)<.002,"strip against the hood underside");
}
assert.equal(ROOM_POINTS.length,6);
const v=buildVilla({manualViewAnimation:true}), prior=v.stats();
const update=bindRoomBounce(v.group);
const segments=new Set();
const modes=new Set(), masks=new Set();
let shade;
v.group.traverse(o=>{
  if(!(o.material instanceof T.MeshStandardMaterial))return;
  if(o.material.name==="salon_lace_glow")shade=o.material;
  const variant=o.material.customProgramCacheKey().split("-room-bounce-v1-")[1];
  if(o.material.emissive.getHex()===0xfffdf8 && !o.material.transparent){
    if(o.userData.wallRanges?.some(r=>r.name==="wall_1f_s_cutdecor"))assert.equal(variant,"entry");
    if(o.parent?.name==="courtyard")assert.equal(variant,"garden");
  }
  if(!variant)return;
  modes.add(variant);
  const shader={uniforms:{},vertexShader:"#include <begin_vertex>\n#include <project_vertex>",fragmentShader:"#include <opaque_fragment>"};
  o.material.onBeforeCompile(shader);
  if(variant==="basin"){
    assert.equal(o.material.name,"manor_fountain_water");
    assert(shader.fragmentShader.includes("float shallow="));
  }else assert(shader.fragmentShader.includes("roomBounceGain * spill * diffuseColor.rgb"));
  if(variant==="entry"){
    const slot=o.userData.wallRanges.find(r=>r.name==="wall_1f_s_cutdecor").slot;
    assert(shader.vertexShader.includes(`villaWallSlot==${slot}.0`));
    assert(!o.material.transparent);
  }
  if(o.name==="wall_batch")assert(shader.vertexShader.includes("villaWallTransform"),"cutaway still composed");
  if(variant==="furniture")assert.match(o.parent.name,/^furn_[123]f$/);
  if(variant==="lift"){
    assert(!o.material.transparent && shader.vertexShader.includes("float strip="));
    segments.add(o.parent.name);
  }
  if(variant==="garden")assert.equal(o.parent.name,"courtyard");
  masks.add(shader.uniforms.roomBounceGain);
});
assert.deepEqual(modes,new Set(["paper","floors","furniture","lift","garden","entry","basin"]));
assert.deepEqual(segments,new Set(["elevator_f1","elevator_f2","elevator_f3"]));
assert.equal(masks.size,1);const gain=[...masks][0];
const original=shade.emissiveIntensity;
for(const phase of ["day","night","dusk","night","day"]){
  update(phase);v.setPhase(phase);
  assert.equal(gain.value,phase==="night"?1:0);
  if(phase==="night")assert(shade.emissiveIntensity>original&&shade.emissiveIntensity<1);
  else assert.equal(shade.emissiveIntensity,original);
  for(let i=0;i<6;i++){
    const light=villaRoomLight(phase,i);assert(light.intensity<6 && light.range<3);
    if(phase==="day")assert.equal(light.intensity,.38*[.90,1.04,.94,1.06,.96,.94][i]);
  }
}
function mounted(){
 let count=0;
 v.groups.furn_1f.traverse(o=>{
   for(const part of o.userData.mountRanges??[])if(part.support===support){
     const a=o.geometry.index;
     for(let i=0;i<o.geometry.drawRange.count;i++){
       const n=a.getX(i);if(n>=part.start&&n<part.start+part.count)count++;
     }
   }
 });
 return count;
}
for(const [view,expected] of [["show",true],["open",false],["show",true]]){
  v.setView(view);v.setAzimuth(0);v.advanceView(performance.now()+700);assert.equal(mounted()>0,expected,view);
}
assert.deepEqual(v.stats(),prior);v.dispose();
console.log("Interior bounce: six emissive pools, restored day/dusk, no new wash draw, kitchen lights track cutaway.",prior);
