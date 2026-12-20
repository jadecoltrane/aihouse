import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { buildVilla } from "../client/src/house/index.ts";
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
const [,sea,night]=villa.groups.exterior_neighborhood.children;
const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <opaque_fragment>"};
sea.material.onBeforeCompile(shader);
assert.match(shader.vertexShader,/smoothstep\(-0\.137, -0\.120, position.y\)/);
assert.match(shader.fragmentShader,/vMalibuSea\*malibuNightWater/);
// Clean sea (Jade 2026-12-20): no wave-like texture in the shader, and the
// baked foam/glint geometry and shore reflections are gone for good.
for(const banned of ["continuousRipple","foam","swell","baySolar"])
  assert(!shader.fragmentShader.includes(banned),`sea shader must not contain ${banned}`);
// Moonlight is one silver band (Jade 2026-12-20), widened and
// strengthened 2026-12-21 so it visibly spreads: the broad
// pow(align,5.) lobe washed the near sea grey-white and must not return.
assert.match(shader.fragmentShader,/pow\(align,60\.\)\*\.55\+pow\(align,16\.\)\*\.16/);
assert(!shader.fragmentShader.includes("pow(align,5.)"),"broad moonlight lobe must not return");
// Romantic dusk sea (Jade 2026-12-21): brightness kept, hues softened
// to low-saturation grey-blue/misty violet under the purple-pink sky,
// fresnel horizon reflection and horizontally elongated cream/gold-
// pink glints inside the moon band.
assert.match(shader.fragmentShader,/vec3\(0\.020,0\.055,0\.125\)/);
assert.match(shader.fragmentShader,/vec3\(0\.050,0\.195,0\.300\)/);
assert.match(shader.fragmentShader,/sheen\*vec3\(\.40,\.32,\.19\)\+glint\*\.48\*vec3\(1\.,\.76,\.64\)/);
assert.match(shader.fragmentShader,/pow\(align,200\.\)/);
assert.match(shader.fragmentShader,/float fres=pow\(1\.-max\(dot\(-ray/);
for(const [phase,strength,scale] of [["day",0,1],["dusk",.18,.64],["night",1,null]]){
  villa.setPhase(phase);
  assert.equal(shader.uniforms.malibuNightWater.value,strength);
  if(scale!==null)assert.equal(sea.material.color.r,scale,"do not change the raised pool's phase scale");
  else assert.equal(sea.material.color.getHex(),0x547599,"night pool scale tint retained");
  assert.equal(night.visible,phase!=="day");
}
villa.dispose();
console.log("Clean night sea in the existing opaque draw; no wave texture, pool scale unchanged.");
