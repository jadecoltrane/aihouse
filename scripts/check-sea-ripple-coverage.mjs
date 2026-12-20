import assert from "node:assert/strict";
import * as T from "three";
import {installNightWater} from "../client/src/house/malibuNightWater.ts";
import {installPoolCaustics} from "../client/src/house/poolCaustics.ts";
// Clean sea (Jade 2026-12-20): no wave-like texture on the sea surface --
// no ripple/swell modulation, foam bands or celestial glint streaks. The
// sea keeps its colour gradient (deep blue at night); only rain rings
// remain while it rains, and the pool caustics stay isolated to the pool.
const mat=new T.MeshBasicMaterial();
const control=installNightWater(mat);
const shader={...T.ShaderLib.basic,uniforms:{}};
mat.onBeforeCompile(shader,{});
assert(shader.vertexShader.includes("position.y"));
assert(shader.fragmentShader.includes("if(vMalibuSea>.01)"));
assert(shader.fragmentShader.includes("nightSea"),"night sea is a clean deep-blue gradient");
for(const banned of ["continuousRipple","foam","swell","waves","baySolar"])
  assert(!shader.fragmentShader.includes(banned),`sea shader must not contain ${banned}`);
for(const [phase,value] of [["day",0],["dusk",.18],["night",1]]){
 control.setPhase(phase);assert.equal(shader.uniforms.malibuNightWater.value,value);
}
const pool=installPoolCaustics(mat,{x:10.45,z:4.10,rx:2.72,rz:1.76,water:.126});
const combined={...T.ShaderLib.basic,uniforms:{}};
mat.onBeforeCompile(combined,{});
assert(!combined.fragmentShader.includes("continuousRipple"),"clean sea survives pool caustics install");
assert(combined.fragmentShader.includes("if(vPoolPoint.z>.995)"),"pool caustics still isolated");
pool.setPhase("night");
assert.equal(combined.uniforms.poolNight.value,1);
mat.dispose();
console.log("Clean sea: gradient only, no wave texture; pool caustics isolated.");
