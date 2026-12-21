import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {createMaterials,applyPhaseToMaterials} from "../client/src/house/materials.ts";
const m=createMaterials(2);
applyPhaseToMaterials(m,"day");
assert.equal(m.terraceLampSoft.emissiveIntensity,m.lampWarm.emissiveIntensity);
assert.equal(m.gardenArbourTrim.emissiveIntensity,m.trim.emissiveIntensity);
applyPhaseToMaterials(m,"night");
assert(m.terraceLampSoft.emissiveIntensity<m.lampWarm.emissiveIntensity*.4);
assert(m.gardenArbourTrim.emissiveIntensity<m.trim.emissiveIntensity*.35);
assert(m.lampGroundSoft.emissiveIntensity<=.13);
console.log("Subdued outdoor lamp finishes, independent indoor lamps, fountain bench.");

const T=await import("three");
const {buildVilla}=await import("../client/src/house/index.ts");
const {EXTERIOR_WHITE,exteriorWhiteFill,bindExteriorWhiteCeiling,exteriorWhitePaintTag}=await import("../client/src/house/exteriorWhite.ts");
assert.equal(exteriorWhiteFill("day").color,EXTERIOR_WHITE.baseColor);
applyPhaseToMaterials(m,"night");
for(const mat of [m.windowTrim,m.trim]){
  assert.equal(mat.userData.villaPaintFamily,"exterior-white");
  assert.equal(mat.emissiveIntensity,exteriorWhiteFill("night").intensity);
}
assert.notEqual(m.lampWarm.userData.villaPaintFamily,"exterior-white");
for(const mobile of [true,false]){
  const authored=new Set();
  const v=buildVilla({mobile,manualViewAnimation:true,onSpatialSnapshot(_root,groups){
    for(const name of ["wall_1f_sunroom","wall_1f_s","slab_2f","roof_main"]){
      groups[name]?.traverse(o=>{if(o.isMesh&&o.material.userData.villaPaintFamily==="exterior-white")authored.add(name)});
    }
  }});
  for(const name of ["wall_1f_sunroom","wall_1f_s","slab_2f","roof_main"])
    assert(authored.has(name),"Shared paint provenance missing from "+name);
  const setMix=v.bindRoomLighting();
  const modes=new Set(), uniform=new Set();
  v.group.traverse(o=>{
    const mat=o.material;
    if(!mat?.userData.exteriorWhiteGate)return;
    assert(mat.transparent===false||mat.userData.villaWallBatch||mat.userData.villaSinkFade,"only sink-fade wall materials are transparent");
    assert.equal(mat.userData.villaPaintFamily,"exterior-white");
    modes.add(mat.userData.exteriorWhiteGate);
    const shader={...T.ShaderLib.standard,uniforms:{}};
    mat.onBeforeCompile(shader,{});
    assert(shader.fragmentShader.includes("min(1.,"+EXTERIOR_WHITE.nightCeiling.toFixed(4)));
    assert(shader.fragmentShader.indexOf("float exteriorWhiteLuma")>shader.fragmentShader.indexOf("#include <tonemapping_fragment>"));
    if(o.name==="wall_batch")assert(shader.vertexShader.includes("villaWallTransform"),"Retain cutaway shader");
    uniform.add(shader.uniforms.exteriorWhiteNight);
  });
  assert.deepEqual([...modes].sort(),["outdoor","roof","wall"]);
  assert.equal(uniform.size,1,"All supported white architecture shares one night control");
  const param=[...uniform][0];
  setMix("day");assert.equal(param.value,0);
  setMix("dusk");assert.equal(param.value,0);
  setMix([0,0,.65,.35]);assert.equal(param.value,.35);
  setMix("night",0);assert.equal(param.value,1,"still caps reflective paint when residents sleep");
  v.dispose();
}
// Source sharing is safe: indoor copies and real emitters retain their own material.
const scene=new T.Group(), exterior=new T.Group(), interior=new T.Group();
exterior.name="courtyard";interior.name="furn_1f";scene.add(exterior,interior);
const paint=new T.MeshStandardMaterial({userData:exteriorWhitePaintTag});
const activeLamp=new T.MeshStandardMaterial({emissive:0xffefcc,emissiveIntensity:2});
const pane=new T.MeshStandardMaterial({transparent:true,opacity:.5,userData:exteriorWhitePaintTag});
const g=new T.BoxGeometry(.1,.1,.1);
const post=new T.Mesh(g,paint), indoorPost=new T.Mesh(g,paint), bulb=new T.Mesh(g,activeLamp), glass=new T.Mesh(g,pane);
exterior.add(post,bulb,glass);interior.add(indoorPost);
bindExteriorWhiteCeiling(scene,{value:1});
assert.notEqual(post.material,paint);
assert.equal(indoorPost.material,paint);
assert.equal(bulb.material,activeLamp);
assert.equal(glass.material,pane);
console.log("Conservatory posts, facade/window/door trim, rails and roof trim share the same night ceiling; dusk, interior paint, glass and lamps are independent.");
