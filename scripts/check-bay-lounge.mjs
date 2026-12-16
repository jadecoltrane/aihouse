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
  assert(p[j]>4.9&&p[j]<8.6&&p[j+2]>-21.8&&p[j+2]<-17.5,"east shore lounge strip, clear of peninsula path and coast");
  assert(p[j+1]<2.15);
}
const villa=buildVilla({manualViewAnimation:true});
const group=villa.groups.exterior_neighborhood;
group.updateMatrixWorld(true);
const [earth,,night]=group.children;
assert.equal(group.children.length,3,"same three opaque batches");
const down=(x,z,mesh)=>new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0))
  .intersectObject(mesh)[0]?.point.y;
assert(down(7.35,-21.15,earth)>2);
assert(down(7.35,-21.03,earth)<.54,"no roof over swing");
for(const x of [6.35-.766,6.35+.766])assert(down(x,-18.18,earth)>.22,"canvas seat");
assert(down(6.35,-18.088,earth)>.37);
assert(down(6.35,-19.39,night)>.64);
const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <fog_fragment>"};
night.material.onBeforeCompile(shader);
assert.match(shader.vertexShader,/bayFireClock/);
assert.match(shader.fragmentShader,/vBayLamp/);
const tick=bindBayFire(villa.group);
villa.setPhase("night");tick(4,false);assert.equal(shader.uniforms.bayFireClock.value,4);
tick(7,true);assert.equal(shader.uniforms.bayFireClock.value,0);
villa.setPhase("day");tick(11,false);assert.equal(shader.uniforms.bayFireClock.value,0);
villa.dispose();
console.log("Peninsula lounge: occupied strip, clear swing, two canvas seats, campfire and reduced motion OK.",tris);
