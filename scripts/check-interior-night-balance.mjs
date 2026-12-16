import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindRoomBounce,CONSERVATORY_NIGHT_SCALE} from "../client/src/house/roomBounce.ts";
assert(CONSERVATORY_NIGHT_SCALE>=.55&&CONSERVATORY_NIGHT_SCALE<=.7,
  "conservatory night scale brings the glass arc toward the exterior level without darkening the room");
import {roomEmission,NIGHT_ROOM_LIGHT} from "../client/src/house/roomLightBudget.ts";
const pools=roomEmission();
pools.setPhase("night");assert.equal(pools.uniforms.roomFill.value,NIGHT_ROOM_LIGHT.fill);
const nightTint=pools.uniforms.roomTint.value.map(c=>c.r);
assert(nightTint.some(c=>c>.72),"local lamp gain increased without raising uniform fill");
pools.setMix([0,0,0,1],0);assert.equal(pools.uniforms.roomFill.value,0);assert(pools.uniforms.roomTint.value.every(c=>c.r===0&&c.g===0&&c.b===0));
pools.setPhase("day");assert.equal(pools.uniforms.roomFill.value,0);
for(const mobile of [true,false]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const update=bindRoomBounce(v.group),roles=new Set(),uniforms=new Set(),stairUniforms=new Set();
 v.group.traverse(o=>{
  if(!(o.material instanceof T.MeshStandardMaterial))return;
  const key=o.material.customProgramCacheKey();
  if(key.includes("-uniform-exterior-stone-v3-")){
    const shader={...T.ShaderLib.standard,uniforms:{}};
    o.material.onBeforeCompile(shader,{});
    assert(shader.fragmentShader.includes("stoneUniformFinish"));
    assert(!shader.fragmentShader.includes("vRoomP"),"stone finish is spatially uniform");
    stairUniforms.add(shader.uniforms.roomFullNight);
    return;
  }
  if(!key.includes("fixture-pools-v24-"))return;
  const shader={...T.ShaderLib.standard,uniforms:{}};
  o.material.onBeforeCompile(shader,{});
  if(/fixture-pools-v24-garden(?![A-Za-z])/.test(key)){
    assert(shader.fragmentShader.includes("float conservatory="),
      "courtyard-batched conservatory frame carries the night scale too");
    assert(shader.fragmentShader.indexOf("float conservatory=")>
      shader.fragmentShader.indexOf("outgoingLight+=localLampGlow"),
      "frame scale applies after the lamp pools, not before them");
  }
  if(shader.fragmentShader.includes("neutralPaint")){
    roles.add(key.includes("-partition")?"partition":"frame");
    assert(shader.fragmentShader.includes("if(roomMask>.5) outgoingLight+=localLampGlow"),"local lamp pools illuminate inward frames and partitions");
  }
  if(shader.fragmentShader.includes("float shoulder=")){
    roles.add("interior");
    if(!key.includes("-lift")){
      assert(shader.fragmentShader.includes("float conservatory="),
        "indoor finishes carry the conservatory night scale");
      assert(shader.fragmentShader.indexOf("float conservatory=")>
        shader.fragmentShader.indexOf("outgoingLight+=localLampGlow"),
        "conservatory scale applies after the lamp pools, not before them");
    }
  }
  if(o.name==="wall_batch")assert(shader.vertexShader.includes("villaWallTransform"));
  uniforms.add(shader.uniforms.roomNightMix);

 });
 assert.deepEqual([...roles].sort(),["frame","interior","partition"]);
 assert(stairUniforms.size>0,"stair correction survives batching");
 update("night");for(const u of uniforms)assert.equal(u.value,1);
 for(const u of stairUniforms)assert.equal(u.value,1);
 update("day");for(const u of uniforms)assert.equal(u.value,0);
 for(const u of stairUniforms)assert.equal(u.value,0);
 v.dispose();
}
console.log("Balanced room fill, local illumination of neutral interior frames, preserved day and cutaway shaders.");
