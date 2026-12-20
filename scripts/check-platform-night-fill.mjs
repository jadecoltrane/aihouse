import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindTerraceGlow,PLATFORM_NIGHT_FILL} from "../client/src/house/terraceGlow.ts";

const creamTarget=PLATFORM_NIGHT_FILL.base+PLATFORM_NIGHT_FILL.albedo*.8;
assert(creamTarget>=.28&&creamTarget<=.36,
  "cream decks readable under deep-blue moonlight (Jade 2026-12-20), still below lit interiors");

for(const mobile of [false,true]){
  const v=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
  const size=v.stats(), bounce=v.bindRoomLighting(), glow=bindTerraceGlow(v.group);
  v.setView("f2");
  v.advanceView(performance.now()+1200);
  v.group.updateMatrixWorld(true);
  const toFloor=(x,z)=>new T.Raycaster(new T.Vector3(x,3.08,z),new T.Vector3(0,-1,0),0,.3)
    .intersectObject(v.groups.slab_2f,true)
    .find(h=>h.object.material.isMeshStandardMaterial && !h.object.material.transparent)?.object;
  const west=toFloor(-2.2,1.55),south=toFloor(2.35,3.42);
  assert.equal(west.material.map.name,"balcony_cream_rosettes","the actual patterned terrace floor is reached");
  assert(south,"the actual south balcony slab is reached");
  const compile=o=>{
    const shader={...T.ShaderLib.standard,uniforms:{}};
    o.material.onBeforeCompile(shader,{});
    return shader;
  };
  const shaders=[compile(west),compile(south)];
  for(const s of shaders){
    assert(s.fragmentShader.includes("platformTarget"));
    assert(s.fragmentShader.indexOf("platformTarget")>s.fragmentShader.indexOf("#include <tonemapping_fragment>"));
    assert(s.fragmentShader.indexOf("platformTarget")<s.fragmentShader.indexOf("#include <colorspace_fragment>"));
  }
  assert(shaders[1].fragmentShader.includes("westDeck||southDeck"));
  assert(shaders[1].vertexShader.includes("modelMatrix*platformLocal"));
  for(const [weights,awake,expected] of [
    [[0,1,0,0],1,0],[[0,0,0,1],1,1],[[0,0,0,1],0,0],[[0,0,.5,.5],.6,.3]
  ]){
    v.setPhaseMix(weights,awake);bounce(weights,awake);glow(weights[3]*awake);
    for(const s of shaders)assert.equal(s.uniforms.terraceNight.value,expected);
  }
  const down=v.groups.furn_1f.children.find(o=>o.isMesh&&o.material.isMeshStandardMaterial);
  assert(!compile(down).fragmentShader.includes("platformTarget"));
  assert.deepEqual(v.stats(),size,"no extra geometry or draws on either renderer");
  v.dispose();
}
console.log("Both real 2F platform surfaces receive scoped post-tonemap night fill, retaining sleep, texture and draw counts.");
