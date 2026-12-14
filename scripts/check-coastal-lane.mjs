import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {ROSE_POINT} from "../client/src/house/malibuRoseWalk.ts";
import {bridgePoint} from "../client/src/house/malibuSeaBridge.ts";

// Regression: the coast ends at the circular deck, not an inland lane.
const villa=buildVilla({manualViewAnimation:true});
villa.group.updateMatrixWorld(true);
const [earth,sea,night]=villa.groups.exterior_neighborhood.children;
const down=new T.Vector3(0,-1,0);
const h=(mesh,x,z)=>new T.Raycaster(new T.Vector3(x,4,z),down).intersectObject(mesh,false)[0]?.point.y;
const {x,z,y,r}=ROSE_POINT;
assert(Math.abs(h(earth,x,z-r+.10)-y)<.004,"last seaward board closes the circular platform");
assert(h(earth,x,z-r+.052)>y+.43,"seaward guardrail");
for(const side of [-1,1])for(const dist of [1.65,2,3]){
  assert.equal(h(earth,x+side*dist,z),undefined,"open ocean on both sides");
  assert(Math.abs(h(sea,x+side*dist,z)+.141)<.012);
}
assert(new T.Raycaster(new T.Vector3(-5.24,1,-38),new T.Vector3(0,0,-1),0,2).intersectObject(earth,false).length,"one white sail above the open bay");
for(const [X,Z] of [[-36,-55],[-46,-43],[-7,-29],[0,-33],[-12,-46],[-20,-54],[-22,-68]]){
  assert.equal(h(earth,X,Z),undefined,"no left headlands, village or palm groves");
  assert.equal(h(night,X,Z),undefined,"no lingering lane lights");
}
for(const off of [-.37,0,.37]){
  let last;
  for(let i=0;i<=196;i++){
    const [u,v,w]=bridgePoint(i/200,off),height=h(earth,u,w);
    assert(height>=v-.006&&height<v+.6,"bridge is continuous to the landing");
    if(i<189)assert(Math.abs(v-height)<.008,"flush unobstructed bridge deck");
    if(i===0||i===196)assert(height>v,"each end anchors in the shoreline");
    if(last!==undefined)assert(Math.abs(height-last)<.1,"no high steps or gaps");
    assert(Math.hypot(u-4.55,w+20.72)>2.5,"bridge stays clear of swing");
    last=height;
  }
}
// Far end reaches the mainland mountain foot (Jade 2026-12-14): the deck
// terminates at the addLanding shoreline (z ≈ -78 at x ≈ -16), never
// mid-sea, and the whole span stays low on the water (peak y ≤ 0.7).
const [endX,endY,endZ]=bridgePoint(1);
assert(endZ<=-78&&endZ>=-80,"bridge far end anchors at the mountain foot shoreline");
assert(Math.abs(endX+16.3)<.01&&Math.abs(endY-.35)<.01,"bridge far end lands at the documented spot");
let peak=0;
for(let i=0;i<=200;i++)peak=Math.max(peak,bridgePoint(i/200)[1]);
assert(peak<=0.7,"bridge stays low on the water, never stands up into the sky");
for(const side of [-1,1]){
  // Lamp posts sit on bridge segments i % 6 === 3 of 46; sample segment 15.
  const [u,v,w]=bridgePoint(15/46,side*.505,.49);
  assert(h(night,u,w)>v,"both white rails carry night-only lamps");
}
for(const Z of [-27.2,-31,-45,-58,-75,-96])for(const X of [-10,x,9]){
  assert(Math.abs(h(sea,X,Z)+.141)<.012,"unbroken open sea");
}
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150);
console.log("Terminal rose deck, clear blue bay and continuous white bridge OK",villa.stats());
villa.dispose();
