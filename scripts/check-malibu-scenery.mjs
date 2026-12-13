import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {malibuShore} from "../client/src/house/malibu.ts";
import {MALIBU_WEST_DOCK as pier} from "../client/src/house/malibuSceneryWestDock.ts";
import {MALIBU_LIGHTHOUSE as beacon} from "../client/src/house/malibuSceneryHills.ts";
import {BAY_HAMLET_HOMES as hamlets} from "../client/src/house/bayHamlets.ts";
import {BAY_WHEEL} from "../client/src/house/bayWheel.ts";
import {coastCamera,FLOOR_VIEW_LABELS} from "../client/src/houseConfig.ts";

globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
villa.setView("coast");
villa.advanceView(performance.now()+450);
villa.group.updateMatrixWorld(true);
assert.equal(FLOOR_VIEW_LABELS.coast,"海滨全景");
assert(villa.groups.roof_main.visible,"coastal camera preserves full house shell");
const [ground,sea,night]=villa.groups.exterior_neighborhood.children;
const ray=(x,z,m)=>new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0)).intersectObject(m,false);
const h=(x,z,m=ground)=>ray(x,z,m)[0]?.point.y;
const c=Math.cos(pier.angle),s=Math.sin(pier.angle),r=malibuShore(pier.angle)-pier.landBack;
const at=(u,v,y=0)=>[(u+r)*c-v*s,y,(u+r)*s+v*c];
for(const u of [1.7,2.75,4.56])for(const v of [-.31,0,.31]){
  const [x,,z]=at(u,v);
  assert(h(x,z)>.05,"front-facing west pier has a walkable board surface");
}
assert(Math.abs(h(...pier.walkStart)-.05)<.012,"west path starts flush at existing overlook");
for(const [x,z] of pier.sails){
  assert(ray(x,z,sea).some(k=>Math.abs(k.point.y+.141)<.002),"far sails float on existing sea");
}
for(const [x,z] of [[-9.65,2.54],[12.67,-4.20]])
  assert(h(x,z)<.70,"near island no longer contains cottages");
for(const [x,z] of hamlets){
  const hits=ray(x,z,ground);
  assert(hits.length>=3,"roof, wall and terrain are present under every distant home");
  const top=hits[0].point.y,bottom=hits.at(-1).point.y;
  assert(top-bottom>.62&&top-bottom<1.5,"homes remain miniature and grounded");
  assert(Math.hypot(x-BAY_WHEEL.x,z-BAY_WHEEL.z)>4,"no residential homes in the wheel's plaza");
}
const wheel=ground.getObjectByName("bay_observation_wheel");
const gate=new T.Vector3(.48,0,1.82).applyMatrix4(wheel.matrixWorld);
assert(h(gate.x,gate.z)>.9,"an open arch marks the wheel approach");
assert(h(gate.x+.45,gate.z+.18)<1.2,"the arch does not span an opaque roof");
const beaconTop=h(beacon.x,beacon.z);
assert(beaconTop>3.6&&beaconTop<15,"the striped beacon stands on a real distal slope");
for(const aspect of [1.42,.523]){
  const p=coastCamera(aspect),a=p.azimuthDeg*Math.PI/180,e=p.elevationDeg*Math.PI/180;
  const t=new T.Vector3(p.target.x,p.target.y,p.target.z);
  const cam=new T.PerspectiveCamera(p.fov,aspect,.5,100);
  cam.position.copy(t).add(new T.Vector3(p.distance*Math.cos(e)*Math.sin(a),p.distance*Math.sin(e),
     -p.distance*Math.cos(e)*Math.cos(a)));
  cam.lookAt(t);cam.updateMatrixWorld();
  for(const pt of [at(3.0,0,.14),[0,7.98,0],[10.45,.1,4.1]]){
    const v=new T.Vector3(...pt).project(cam);
    assert(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,"new vista frames harbor, villa, pool");
  }
}
assert(!night.visible,"decorative lights do not render during clear day");
villa.setPhase("night");
assert(night.visible,"landmark and harbor glow share the single nighttime batch");
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"keeps the accepted static cap");
console.log("Malibu scenery OK: western pier and sails, distant hillside cottages and open wheel entry, grounded beacon and an independent coastal camera.");
villa.dispose();
