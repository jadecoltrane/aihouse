import assert from "node:assert/strict";
import * as T from "three";
import {bindRoomLightBudget} from "../client/src/house/roomLightBudget.ts";
import {ROOM_POINTS} from "../client/src/house/roomBounce.ts";
import {villaRoomLight} from "../client/src/house/sunlitSky.ts";

const group=new T.Group(), lit=new T.MeshStandardMaterial(), flat=new T.MeshBasicMaterial();
group.add(new T.Mesh(new T.BoxGeometry(),lit),new T.Mesh(new T.BoxGeometry(),[lit,flat]));
lit.customProgramCacheKey=()=>"room-effects";
lit.onBeforeCompile=shader=>{shader.fragmentShader+="\n// prior room effect";};
const original=flat.onBeforeCompile;
bindRoomLightBudget(group);
assert.equal(original,flat.onBeforeCompile);
assert.equal(lit.customProgramCacheKey(),"room-effects|villa-point-radius-v1");
const shader={fragmentShader:T.ShaderLib.standard.fragmentShader};
lit.onBeforeCompile(shader,{});
const f=shader.fragmentShader;
assert(f.endsWith("// prior room effect"));
assert.equal(f.match(/vec3 villaDelta/g)?.length,1);
assert(f.includes("pointLight.distance <= 0.0"));
assert(f.indexOf("dot(villaDelta")<f.indexOf("getPointLightInfo("));
assert(f.includes("getPointShadow(")&&f.includes("getDirectionalLightInfo("));
assert(T.ShaderChunk.lights_pars_begin.includes("saturate( 1.0 - pow4( lightDistance / cutoffDistance ) )"),
  "recheck finite light falloff on Three upgrades");
for(const phase of ["day","dusk","night"]){
  const emitters=ROOM_POINTS.map((positions,i)=>({
    position:new T.Vector3(...positions[phase==="night"?1:0]),
    radius:villaRoomLight(phase,i).range,
  }));
  const hits=p=>emitters.filter(({position,radius})=>radius<=0||p.distanceToSquared(position)<radius*radius).length;
  assert.equal(hits(new T.Vector3(.55,.21,4.32)),0,"entry stairs skip room BRDFs");
  assert.equal(hits(new T.Vector3(0,0,-18)),0,"open sea skips room BRDFs");
  assert(hits(new T.Vector3(-2,1,-1.2))>=1,"retain the kitchen pool");
}
console.log("Finite point light guards: existing shading, phase pools, custom hooks and unlimited lights preserved.");
