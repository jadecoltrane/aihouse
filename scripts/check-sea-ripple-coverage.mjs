import assert from "node:assert/strict";
import * as T from "three";
import {installNightWater} from "../client/src/house/malibuNightWater.ts";
import {installPoolCaustics} from "../client/src/house/poolCaustics.ts";
const mat=new T.MeshBasicMaterial();
const control=installNightWater(mat);
const shader={...T.ShaderLib.basic,uniforms:{}};
mat.onBeforeCompile(shader,{});
assert(shader.vertexShader.includes("position.y"));
assert(shader.fragmentShader.includes("if(vMalibuSea>.01)"));
assert(shader.fragmentShader.includes("continuousRipple"));
assert(shader.fragmentShader.includes("outgoingLight*=1.+strength*continuousRipple"));
assert(shader.fragmentShader.indexOf("continuousRipple")<shader.fragmentShader.indexOf("float sol="),"base ripples independent of directional reflection");
assert(shader.fragmentShader.includes("broadDetail")&&shader.fragmentShader.includes("dFdx(p)"));
for(const [phase,value] of [["day",0],["dusk",.18],["night",1]]){
 control.setPhase(phase);assert.equal(shader.uniforms.malibuNightWater.value,value);
}
const pool=installPoolCaustics(mat,{x:10.45,z:4.10,rx:2.72,rz:1.76,water:.126});
const combined={...T.ShaderLib.basic,uniforms:{}};
mat.onBeforeCompile(combined,{});
assert(combined.fragmentShader.includes("continuousRipple"));
assert(combined.fragmentShader.includes("if(vPoolPoint.z>.995)"),"pool caustics still isolated");
pool.setPhase("night");
assert.equal(combined.uniforms.poolNight.value,1);
mat.dispose();
console.log("Continuous sea ripples, distance filtering and isolated pool caustics.");
