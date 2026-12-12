import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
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
  assert.equal(shader.uniforms.uCurtainAmount.value,.019);
  assert(steam.visible);
  assert.equal(steam.material.uniforms.uTeaTime.value,2.73);
  life.update(5,true);
  assert.equal(shader.uniforms.uCurtainAmount.value,0);
  assert(!steam.visible);
}
assert(house.stats().drawCalls<=150);
house.dispose();
console.log("Indoor life OK: batched curtains, anchored/cullable single-draw steam and static reduced-motion state.");
