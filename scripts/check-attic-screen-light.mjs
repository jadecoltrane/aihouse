import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {awakeLighting} from "../client/src/house/continuousEnvironment.ts";
for(const mobile of [false,true]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const mats=new Set();
 v.group.traverse(o=>{
   if(o.isMesh&&!Array.isArray(o.material)&&o.material.userData.atticScreenLight)mats.add(o.material);
 });
 assert(mats.size>0,"privacy glass material survives batching");
 for(const [w,awake,night] of [[[0,1,0,0],1,0],[[0,0,1,0],1,.55],[[0,0,0,1],1,1],[[0,0,0,1],0,1]]){
   v.setPhaseMix(w,awake);
   for(const mat of mats){
     const control=mat.userData.atticScreenLight;
     assert.equal(control.night.value,night);assert.equal(control.awake.value,awake);
     assert.equal(mat.opacity,.44);
     const shader={...T.ShaderLib.standard,uniforms:{}};
     mat.onBeforeCompile(shader,{});
     assert.equal(shader.uniforms.atticScreenNight.value,night);
     assert.equal(shader.uniforms.atticScreenAwake.value,awake);
   }
 }
 v.dispose();
}
assert.equal(awakeLighting(23),0);
assert.equal(awakeLighting(6),0);
assert.equal(awakeLighting(6+1/60),1);
assert(Math.abs(awakeLighting(23-6/3600)-.5)<1e-8);
console.log("Privacy glass day/night and bedtime controls; original clock unchanged.");
