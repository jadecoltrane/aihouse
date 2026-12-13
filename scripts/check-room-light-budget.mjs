import assert from "node:assert/strict";
import * as T from "three";
import {roomEmission,ROOM_POINTS} from "../client/src/house/roomLightBudget.ts";
import {villaRoomLight} from "../client/src/house/sunlitSky.ts";
import {readFileSync} from "node:fs";
const scene=readFileSync(new URL("../client/src/scene.tsx",import.meta.url),"utf8");
assert(!scene.includes("new THREE.PointLight"));
assert.equal(scene.match(/castShadow = true/g)?.length,1);
const pools=roomEmission();
for(const phase of ["day","dusk","night"]){
  pools.setPhase(phase);
  for(const [i,c] of pools.uniforms.roomCentre.value.entries()){
    assert.deepEqual(c.toArray().slice(0,3),ROOM_POINTS[i][phase==="night"?1:0]);
    assert(Math.abs(1/Math.sqrt(c.w)-villaRoomLight(phase,i).range)<1e-6);
    assert(pools.uniforms.roomTint.value[i].r>0);
  }
  const emitters=ROOM_POINTS.map((positions,i)=>({
    position:new T.Vector3(...positions[phase==="night"?1:0]),
    radius:villaRoomLight(phase,i).range,
  }));
  const hits=p=>emitters.filter(({position,radius})=>radius<=0||p.distanceToSquared(position)<radius*radius).length;
  assert.equal(hits(new T.Vector3(.55,.21,4.32)),0,"entry stairs skip room BRDFs");
  assert.equal(hits(new T.Vector3(0,0,-18)),0,"open sea skips room BRDFs");
  assert(hits(new T.Vector3(-2,1,-1.2))>=1,"retain the kitchen pool");
}
console.log("Room emission OK: six local colour pools, one shadow caster, zero room point lights.");
