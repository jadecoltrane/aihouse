import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials,addTieBackCurtains} from "../client/src/house/materials.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {bindIndoorLife,TEA_STEAM_NAME} from "../client/src/house/indoorLife.ts";

globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const house=buildVilla();
const life=bindIndoorLife(house.group);
const steam=house.group.getObjectByName(TEA_STEAM_NAME);
assert(life.teaSteam && steam?.isMesh);
assert.equal(steam.parent,house.groups.furn_1f);
assert.equal(steam.visible,false);
assert.equal(steam.frustumCulled,true);
assert(Math.abs(steam.position.y-.3255)<1e-6 && steam.position.x===1.23 && steam.position.z===-3.87);
assert(!steam.castShadow && !steam.receiveShadow && !steam.material.depthWrite);
assert.equal(steam.geometry.getIndex().count,12,"one four-triangle draw");
const mats=new Set();
let count=0;
house.group.traverse(o=>{
  const a=o.geometry?.getAttribute("curtainMotion");
  if(!a)return;
  count++;
  assert.equal(a.count,o.geometry.getAttribute("position").count,"attributes survived batching");
  assert(o.material.transparent && !o.castShadow && !o.receiveShadow);
  for(let i=0;i<a.count;i++){
    assert(a.getX(i)>=0 && a.getX(i)<=1);
    assert(Math.abs(a.getZ(i))+Math.abs(a.getW(i))===1,"normal only along one facade axis");
  }
  mats.add(o.material);
});
assert(count>0 && count===life.curtainBatches);
for(const m of mats){
  const shader={uniforms:{},vertexShader:"\n#include <begin_vertex>\n"};
  m.onBeforeCompile(shader,{});
  life.update(2.73,false);
  assert.equal(shader.uniforms.uCurtainClock.value,2.73);
  assert.equal(shader.uniforms.uCurtainAmount.value,.086);
  assert.match(shader.vertexShader,/along\s*\*/,"breeze must also read from the front");
  assert.match(shader.vertexShader,/- outward/,"billow only into the room");
  assert(steam.visible);
  assert.equal(steam.material.uniforms.uTeaTime.value,2.73);
  life.update(5,true);
  assert.equal(shader.uniforms.uCurtainAmount.value,0);
  assert(!steam.visible);
}
// Check both free edges of every tied panel. The bound covers every phase
// (including unsampled extrema), not just our still-camera captures.
const fabric=createMaterials();
for(const {width:w,height:h} of WINDOWS.filter(w=>!w.picture && w.type==="B")){
  const group=new T.Group();
  addTieBackCurtains(group,fabric,0,0,0,w,h,"s");
  const sheets=group.children[0].children.filter(o=>o.geometry.getAttribute("curtainMotion"));
  assert.equal(sheets.length,2);
  for(const sheet of sheets){
    const p=sheet.geometry.getAttribute("position"), motion=sheet.geometry.getAttribute("curtainMotion");
    assert(sheet.material.forceSinglePass && sheet.geometry.hasAttribute("color"));
    let rail=0, tie=0, hem=0;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i), a=motion.getX(i);
      if(Math.abs(y-h/2-.02)<1e-5){rail++;assert(a<1e-5);}
      if(Math.abs(y+h*.14)<1e-5){tie++;assert(a<1e-5);}
      if(Math.abs(y+h/2-.04)<1e-5){hem++;assert(a>.999);}
      assert(p.getZ(i)+sheet.position.z<=-.09999,"cloth never reaches glazing");
      assert(Math.abs(p.getX(i))-.086*.83*a>w*.25,"center half stays clear at peak swing");
    }
    assert(rail>=2 && tie>=2 && hem>=2,"both edges supported at each anchor");
  }
}
assert(house.stats().drawCalls<=150);
house.dispose();
console.log("Indoor life OK: batched curtains, anchored/cullable single-draw steam and static reduced-motion state.");
