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
// Only the cottage windows should glow in the middle distance. The
// original near promenade and offshore lighthouse remain independent.
const points=night.geometry.attributes.position;
const phase=night.geometry.getAttribute("lampPhase");
const houses=new Set();
for(let i=0;i<points.count;i++){
  const x=points.getX(i),z=points.getZ(i);
  if(z>=-27.2||Math.abs(x)>16)continue;
  assert(z<-55&&z>-72&&phase.getX(i)===0,"no lights or lanterns lining the lane");
  houses.add(Math.round(z*10));
}
assert(houses.size>=3&&houses.size<=5,"few softly lit cottages");
const [day,lights]=villa.groups.exterior_neighborhood.userData.coastalLaneTriangles;
assert(day<4100&&lights<=24,"open lane fits batched mobile budget");
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150);
console.log("Open rose deck, tapering coast lane and village lights OK",villa.stats());
villa.dispose();
