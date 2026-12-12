import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {buildVilla} from "../client/src/house/index.ts";
import {bindBayFire} from "../client/src/house/bayLounge.ts";

const villa=buildVilla({manualViewAnimation:true});
const coast=villa.group.getObjectByName("malibu_night_accents");
const garden=villa.group.getObjectByName("night_garden_and_conservatory");
const tick=bindBayFire(villa.group);
villa.setPhase("day");
assert(!coast.visible&&!garden.visible);
villa.setPhase("night");
assert(coast.visible&&garden.visible);
for(const mesh of [coast,garden]){
  const {geometry,material}=mesh;
  const {lampPhase,bayRidge,position}=geometry.attributes;
  assert(lampPhase.normalized&&lampPhase.count===position.count);
  const codes=new Set();
  let lit=0;
  for(let j=0;j<lampPhase.count;j++){
    if(!lampPhase.getX(j))continue;
    if(mesh===coast){
      assert(!bayRidge.getX(j),"far shore stays static");
      assert(position.getY(j)>.07,"water reflections excluded");
    }else assert(position.getY(j)<.48,"facade and wall lantern stay static");
    lit++;
    codes.add(lampPhase.getX(j));
  }
  assert.equal(codes.size>= (mesh===coast?100:6),true);
  assert(lit<position.count);
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <color_vertex>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <fog_fragment>"};
  material.onBeforeCompile(shader);
  const clock=shader.uniforms.lampSeconds;
  assert.equal(clock,coast.userData.bayFireClock);
  assert(shader.vertexShader.includes("lampPhase>0.0"));
  if(mesh===coast){
    assert(shader.vertexShader.includes("bayFireClock"));
    assert(shader.fragmentShader.includes("vBayLamp"));
  }
  const version=lampPhase.version;
  tick(1,false);assert.equal(clock.value,1);
  tick(4.51,false);assert.equal(clock.value,4.51);
  tick(9,true);assert.equal(clock.value,0);
  assert.equal(version,lampPhase.version);
  console.log(mesh.name,{lit,total:position.count,phases:codes.size});
}
assert(!villa.group.getObjectByName("malibu_sea_and_pool_batch").geometry.attributes.lampPhase);
console.log("Breathing lights OK",villa.stats());
villa.dispose();
