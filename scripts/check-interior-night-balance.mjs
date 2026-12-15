import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";
import {roomEmission} from "../client/src/house/roomLightBudget.ts";
const pools=roomEmission();
pools.setPhase("night");assert.equal(pools.uniforms.roomFill.value,.145);
pools.setPhase("day");assert.equal(pools.uniforms.roomFill.value,0);
for(const mobile of [true,false]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const update=bindRoomBounce(v.group),roles=new Set(),uniforms=new Set();
 v.group.traverse(o=>{
  if(!(o.material instanceof T.MeshStandardMaterial))return;
  const key=o.material.customProgramCacheKey();
  if(!key.includes("fixture-pools-v16-"))return;
  const shader={...T.ShaderLib.standard,uniforms:{}};
  o.material.onBeforeCompile(shader,{});
  if(shader.fragmentShader.includes("neutralPaint"))roles.add(key.includes("-partition")?"partition":"frame");
  if(shader.fragmentShader.includes("float shoulder="))roles.add("interior");
  if(o.name==="wall_batch")assert(shader.vertexShader.includes("villaWallTransform"));
  uniforms.add(shader.uniforms.roomNightMix);
 });
 assert.deepEqual([...roles].sort(),["frame","interior","partition"]);
 update("night");for(const u of uniforms)assert.equal(u.value,1);
 update("day");for(const u of uniforms)assert.equal(u.value,0);
 v.dispose();
}
console.log("Lower room fill, neutral interior frames, preserved day and cutaway shaders.");
