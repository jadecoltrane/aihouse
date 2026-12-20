import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {roomEmission,NIGHT_ROOM_LIGHT,ROOM_LAMP_SLOTS,poolFragment} from "../client/src/house/roomLightBudget.ts";
import {TERRACE_BULB_REFERENCE,NORMAL_LAMP_POWER,MAIN_LAMP_EXTRA} from "../client/src/house/indoorLampFinish.ts";
const root=new T.Group();
root.userData.roomFixtures=[[{point:[0,2,0],range:2,power:.72,kind:"table",priority:2},{point:[1,2,0],range:3,power:1.53,kind:"pendant",priority:9,main:true}],[],[]];
const pools=roomEmission(root);
pools.setPhase("night");
assert.equal(pools.uniforms.roomTint.value[0].r,NORMAL_LAMP_POWER);
assert.equal(pools.uniforms.roomTint.value[1].r,NORMAL_LAMP_POWER+MAIN_LAMP_EXTRA);
assert.equal(pools.uniforms.roomFill.value,NIGHT_ROOM_LIGHT.fill);
assert.equal(pools.uniforms.roomCentre.value.length,ROOM_LAMP_SLOTS*3);
assert.equal(pools.uniforms.roomCentre.value[0].w,1/(NIGHT_ROOM_LIGHT.ordinaryRange**2));
assert.equal(pools.uniforms.roomCentre.value[1].w,1/(NIGHT_ROOM_LIGHT.mainRange**2));
assert.equal(pools.uniforms.annexFill.value,.24,"tea room and conservatory fill follows the brighter night");
assert(NIGHT_ROOM_LIGHT.fill<=.14 && NIGHT_ROOM_LIGHT.poolShoulder>=.55 && NIGHT_ROOM_LIGHT.downwash>=.8,
 "obvious warm pools (Jade 2026-12-20): less shoulder compression, stronger floor wash, fill still restrained");
assert(NORMAL_LAMP_POWER>=1.4 && MAIN_LAMP_EXTRA>=1.2,"lamp powers raised for an unmistakable difference");
assert(poolFragment.includes(`float poolShoulder=houseInterior?${NIGHT_ROOM_LIGHT.poolShoulder}:${NIGHT_ROOM_LIGHT.annexShoulder}`));
assert(poolFragment.includes("peak/poolShoulder"));
assert(poolFragment.includes(`down*pool*mix(1.,${NIGHT_ROOM_LIGHT.downwash},indoorNight)`));
assert(poolFragment.includes("k<"+ROOM_LAMP_SLOTS));
pools.setMix([0,0,0,1],0);
assert(pools.uniforms.roomTint.value.every(c=>c.r===0&&c.g===0&&c.b===0));
assert.equal(pools.uniforms.roomFill.value,0);
assert.equal(pools.uniforms.annexFill.value,0);
pools.setPhase("day");
assert.equal(pools.uniforms.roomPoolNight.value,0);
assert.equal(pools.uniforms.roomCentre.value[0].w,1/4);
assert.equal(pools.uniforms.roomCentre.value[1].w,1/9);
for(const mobile of [false,true]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const lamps=new Set();
 v.group.traverse(o=>{if(o.isMesh&&o.material?.userData?.indoorLampReference)lamps.add(o.material);});
 assert(lamps.size>=2,"actual indoor lamp materials survived batching");
 const uniforms=[];
 for(const mat of lamps){
   const s={...T.ShaderLib.standard,uniforms:{}};
   mat.onBeforeCompile(s,{});
   assert.equal(s.uniforms.indoorLampReference.value.getHex(),TERRACE_BULB_REFERENCE);
   assert(s.fragmentShader.includes("lampReference"));
   uniforms.push(s.uniforms.indoorLampActive);
 }
 for(const [w,a,expected] of [[[0,1,0,0],1,0],[[0,0,0,1],1,1],[[0,0,0,1],0,0]]){
   v.setPhaseMix(w,a);for(const u of uniforms)assert.equal(u.value,expected);
 }
 v.dispose();
}
console.log("Indoor bulbs share terrace reference; main pools add extra brightness; sleep stays dark.");
