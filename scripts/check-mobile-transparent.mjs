import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials,applyPhaseToMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {bindIndoorLife,TEA_STEAM_NAME} from "../client/src/house/indoorLife.ts";

const phone=createMaterials(2,true,true),desk=createMaterials(2,true,false);
for(const k of ["glass","glassInner","glassDark","glassElevator"]){
  const m=phone[k],d=desk[k];
  assert(m instanceof T.MeshBasicMaterial&&d instanceof T.MeshStandardMaterial);
  assert(m.transparent&&!m.depthWrite&&m.side===T.DoubleSide&&m.forceSinglePass);
  assert.equal(m.opacity,d.opacity,"preserve the see-through layering");
}
applyPhaseToMaterials(phone,"day");assert(!phone.halo.visible);
applyPhaseToMaterials(phone,"night");assert(phone.halo.visible&&phone.halo.forceSinglePass&&phone.halo.opacity>0);
applyPhaseToMaterials(phone,"day");assert(!phone.halo.visible&&phone.halo.opacity===0);
const villa=buildVilla({manualViewAnimation:true,lowCostGlass:true});
const steam=villa.group.getObjectByName(TEA_STEAM_NAME),life=bindIndoorLife(villa.group);
assert(steam);
life.update(1,false,false);assert(steam.visible);
life.update(2,false,true);assert(!steam.visible,"steam costs no fill while phone camera moves");
life.update(3,false,false);assert(steam.visible);
life.update(4,true,false);assert(!steam.visible);
const layers=new Set();
villa.group.traverse(o=>{
  if(o.isMesh&&o.material instanceof T.MeshBasicMaterial&&o.material.transparent&&o.renderOrder>=10&&o.renderOrder<=12){
    assert(!o.castShadow&&!o.receiveShadow);
    layers.add(o.renderOrder);
  }
});
assert.deepEqual([...layers].sort(),[10,11,12]);
const day=villa.stats();
villa.setPhase("night");
const night=villa.stats();
assert.equal(day.drawCalls,night.drawCalls,"static budget counts even currently hidden materials");
// Standalone legacy test retains the original absolute budget; the unified
// runner checks that budget separately against the audited production baseline.
if(!process.argv.includes("--layers-only"))
  for(const s of [day,night])assert(s.drawCalls<=150&&s.triangles<=300000);
villa.dispose();
for(const mats of [phone,desk]){
  for(const x of mats.textures)x.dispose();
  for(const x of Object.values(mats))if(x instanceof T.Material)x.dispose();
}
console.log("Mobile transparency: four Basic pane materials, single pass, same layers; zero daytime halo and no steam during orbit.");
