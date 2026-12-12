import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { buildVilla } from "../client/src/house/index.ts";
import { addShoreLightReflections } from "../client/src/house/malibuNightWater.ts";
import { malibuShore, PaintBatch } from "../client/src/house/malibu.ts";
import { MALIBU_FAR_LIGHTS } from "../client/src/house/malibuRidgeHaze.ts";
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
const [,sea,night]=villa.groups.exterior_neighborhood.children;
const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <opaque_fragment>"};
sea.material.onBeforeCompile(shader);
assert.match(shader.vertexShader,/smoothstep\(-0\.137, -0\.120, position.y\)/);
assert.match(shader.fragmentShader,/vMalibuSea\*malibuNightWater/);
for(const [phase,strength,scale] of [["day",0,1],["dusk",.18,.64],["night",1,.115]]){
  villa.setPhase(phase);
  assert.equal(shader.uniforms.malibuNightWater.value,strength);
  assert.equal(sea.material.color.r,scale,"do not change the raised pool's phase scale");
  assert.equal(night.visible,phase!=="day");
}
const glints=new PaintBatch();
const facets=addShoreLightReflections(glints,malibuShore,-.141,MALIBU_FAR_LIGHTS);
assert(facets>=180&&facets<=600);
const mesh=glints.mesh("check_glints",false);
const pos=mesh.geometry.getAttribute("position"),norm=mesh.geometry.getAttribute("normal");
for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  assert(Math.hypot(x,z)>malibuShore(Math.atan2(z,x))+.72);
  assert(norm.getY(i)>.97,"reflection facets face the sky");
  assert(Math.abs(pos.getY(i)-(-.141+.0051))<1e-6);
}
mesh.geometry.dispose();mesh.material.dispose();villa.dispose();
console.log("Night sea stays in the existing opaque draw; grounded amber reflections and unchanged dusk/day/pool behavior.");
