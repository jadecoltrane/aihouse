import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {lane} from "../client/src/house/malibuCoastalLane.ts";
import {ROSE_POINT} from "../client/src/house/malibuRoseWalk.ts";
const villa=buildVilla({manualViewAnimation:true});
villa.group.updateMatrixWorld(true);
const [earth,,night]=villa.groups.exterior_neighborhood.children;
const down=new T.Vector3(0,-1,0);
const h=(x,z)=>new T.Raycaster(new T.Vector3(x,1.52,z),down).intersectObject(earth,false)[0]?.point.y;
for(const lateral of [-.36,0,.36]){
  for(let i=0;i<=120;i++){
    const z=ROSE_POINT.z+1.4-i*.024;
    assert(Math.abs(h(ROSE_POINT.x+lateral,z)-ROSE_POINT.y)<.004,'arch and both deck chords clear');
  }
}
for(const side of [-.68,0,.68]){
  let prev=ROSE_POINT.y;
  for(let i=0;i<=307;i++){
    const t=i/20,p=lane(t),x=p.x+p.nx*p.w*side,z=p.z+p.nz*p.w*side;
    const y=h(x,z);
    assert(y>.04&&Math.abs(y-prev)<.022,`no barrier, hole or steps at ${x},${z},h=${y} prev=${prev}`);
    prev=y;
  }
}
const points=night.geometry.attributes.position;
assert(Array.from({length:points.count},(_,i)=>points.getZ(i)).filter(z=>z< -55).length>80,"distant windows and lights");
const phase=night.geometry.getAttribute("lampPhase");
const codes=new Set();
for(let i=0;i<points.count;i++){
  if(points.getZ(i)<-32&&points.getZ(i)>-70&&phase.getX(i)>0)codes.add(phase.getX(i));
}
assert(codes.size>=25,"path lighting phases are staggered");
assert(lane(16).w<.55*lane(0).w&&lane(16).z< -69);
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150);
console.log("Open rose deck, tapering coast lane and village lights OK",villa.stats());
villa.dispose();
