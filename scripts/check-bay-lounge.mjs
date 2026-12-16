import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {addBayLounge,bindBayFire} from "../client/src/house/bayLounge.ts";
import {PaintBatch} from "../client/src/house/malibu.ts";
import {buildVilla} from "../client/src/house/index.ts";
const land=new PaintBatch(), lights=new PaintBatch();
addBayLounge(land,lights);
const tris=(land.p.length+lights.p.length)/9;
assert(tris<=750);
for(const {p} of [land,lights])for(let j=0;j<p.length;j+=3){
  assert(p[j]>14.6&&p[j]<20.1&&p[j+2]>-11.2&&p[j+2]<-7.6,"north-east shore lounge strip, clear of the east promenade and coast");
  assert(p[j+1]<2.15);
}
const villa=buildVilla({manualViewAnimation:true});
const group=villa.groups.exterior_neighborhood;
group.updateMatrixWorld(true);
const [earth,,night]=group.children;
assert.equal(group.children.length,3,"same three opaque batches");
const down=(x,z,mesh)=>new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0))
  .intersectObject(mesh)[0]?.point.y;
assert(down(18.82,-9.71,earth)>2);
assert(down(18.72,-9.65,earth)<.54,"no roof over swing");
for(const [x,z] of [[16.14,-8.43],[15.37,-9.76]])assert(down(x,z,earth)>.20,"canvas seat");
assert(down(15.67,-9.05,earth)>.32);
assert(down(16.8,-9.7,night)>.64);
const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <fog_fragment>"};
night.material.onBeforeCompile(shader);
assert.match(shader.vertexShader,/bayFireClock/);
assert.match(shader.fragmentShader,/vBayLamp/);
const tick=bindBayFire(villa.group);
villa.setPhase("night");tick(4,false);assert.equal(shader.uniforms.bayFireClock.value,4);
tick(7,true);assert.equal(shader.uniforms.bayFireClock.value,0);
villa.setPhase("day");tick(11,false);assert.equal(shader.uniforms.bayFireClock.value,0);
villa.dispose();
console.log("NE shore lounge: occupied strip, clear swing, two canvas seats, campfire and reduced motion OK.",tris);
