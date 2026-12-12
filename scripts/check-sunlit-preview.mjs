import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { PHASE_LOOK } from "../client/src/houseConfig.ts";
import { phaseLook, villaRoomLight } from "../client/src/house/sunlitSky.ts";
import { createMaterials } from "../client/src/house/materials.ts";
for(const phase of ["dusk","night"])assert.equal(phaseLook(phase),PHASE_LOOK[phase]);
const day=phaseLook("day");
assert(day.fogNear >= PHASE_LOOK.day.fogNear+24 && day.fogFar > day.fogNear);
assert(day.interiorLightIntensity <= PHASE_LOOK.day.interiorLightIntensity);
for (const phase of ["day","dusk","night"]) {
  const before=villaRoomLight(phase,99);
  assert.equal(before.intensity,phaseLook(phase).interiorLightIntensity);
  assert.equal(before.range,PHASE_LOOK[phase].interiorLightRange);
  const lights=Array.from({length:6},(_,i)=>villaRoomLight(phase,i));
  assert(lights.every(l=>l.range<3));
  assert(new Set(lights.map(l=>l.color)).size===6);
  if(phase==="night") assert(lights.every(l=>l.intensity<before.intensity));
}
const old=createMaterials(4), bright=createMaterials(4,true);
assert.notEqual(old.lawn.color.getHex(),bright.lawn.color.getHex());
assert.equal(old.textures.length,bright.textures.length);
console.log("Clear daylight palette: calmer localized lights and unchanged global dusk/night exposure.");
