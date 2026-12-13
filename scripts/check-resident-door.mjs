import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildVilla} from "../client/src/house/index.ts";
import {TEA_DOOR, RESIDENT_DOOR_LEAF, bindResidentDoors} from "../client/src/house/residentDoors.ts";
import {captureVillaWalkGeometry} from "../client/src/house/villaWalkGeometry.ts";
import {createVillaNavigator} from "../client/src/house/villaWalkRoute.ts";
import {OPENING_ACTOR_PLACEMENTS} from "../client/src/openingActorPlacement.ts";
import {ResidentLifeDirector} from "../client/src/residentLife.ts";

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const one=(x,z)=>({floor:1,x,z}), a=one(...TEA_DOOR.a), b=one(...TEA_DOOR.b);
const makeNav=v=>createVillaNavigator(captureVillaWalkGeometry(v.group,v.groups),{radius:.32,height:1.08});

for (const mobile of [false,true]) {
  const v=buildVilla({manualViewAnimation:true,mobile});
  v.setView("show"); v.advanceView(performance.now()+500);
  const leaves=[];
  v.group.traverse(o=>{if(o.name===RESIDENT_DOOR_LEAF)leaves.push(o);});
  assert.equal(leaves.length,2);
  assert(leaves.every(l=>l.children.length>0), "mobile and desktop retain hinge meshes after batching");
  const closed=makeNav(v);
  assert(closed.clear(a)&&closed.clear(b));
  assert(!closed.clearSegment(a,b),"closed physical glass blocks the route");
  assert(closed.clearSegment(one(1.75,-1.65),a),"safe approach to the door");
  const ctrl=bindResidentDoors(v.groups);
  const radians=()=>Math.abs(leaves[0].rotation.y);
  assert(!ctrl.request("chii",[{x:2,z:TEA_DOOR.hingeZ}]),"do not swing into a bystander");
  ctrl.tick(1,[]);
  assert.equal(radians(),0);
  assert(!ctrl.request("chii",[]));
  ctrl.tick(.275,[]);
  assert(radians()>0 && radians()<Math.PI/2);
  assert(!ctrl.request("chii",[]),"actor must wait until fully open");
  ctrl.tick(.275,[]);
  assert(ctrl.request("chii",[]));
  assert(!ctrl.request("gemini",[]),"exclusive passage");
  assert(makeNav(v).clearSegment(a,b),"open leaves, walls, floor and furniture clear a .32H capsule");
  ctrl.release("chii");
  ctrl.tick(.2,[b]);
  assert.equal(radians(),Math.PI/2);
  ctrl.tick(.5,[{x:2,z:TEA_DOOR.hingeZ}]);
  assert.equal(radians(),Math.PI/2,"no closing through a body");
  ctrl.tick(1,[b]);
  assert.equal(radians(),0);
  v.setView("open"); v.setAzimuth(0); v.advanceView(performance.now()+500);
  assert(leaves.every(o=>!o.parent.visible || !o.parent.parent.visible),"cutaway hides leaves");
  assert(!closed.clearSegment(a,b),"cutaway does not change physical access");
  v.dispose();
}

// Exercise the normal director and the real authored GLB, not a separate route player.
const v=buildVilla({manualViewAnimation:true});
const leaves=[];
v.group.traverse(o=>{if(o.name===RESIDENT_DOOR_LEAF)leaves.push(o);});
const director=new ResidentLifeDirector(v.groups);
director.setClockForTest(new Date(2026,11,13,10,30));
const p0=OPENING_ACTOR_PLACEMENTS.find(p=>p.id==="chii");
const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(fs.readFileSync(new URL("../assets/models/chii.glb",import.meta.url))).buffer,"");
const anchor=new T.Group();
anchor.position.set(p0.x,0,p0.z); anchor.rotation.y=p0.yaw;
v.groups.furn_1f.add(anchor); anchor.add(gltf.scene);
director.register({id:"chii",anchor,point:new T.Sphere(),reveal:{value:1},mixer:new T.AnimationMixer(gltf.scene),
  clips:new Map(gltf.animations.map(c=>[c.name,c]))},"f1",false,"Idle");
let posedSamples=0;
const vertex=new T.Vector3();
let prev=anchor.position.z, wait=false, went=false, returned=false, closedInside=false, paused=false;
const frame=1/60;
for(let i=0;i<2400;i++){
  director.tickShared(frame);
  director.tickResident("chii",frame,true,false);
  const status=director.getResidentSnapshot("chii");
  if(status.phase==="door-wait")wait=true;
  const z=anchor.position.z, angle=Math.abs(leaves[0].rotation.y);
  if(z < -3.30 && angle===0)closedInside=true;
  if (Math.abs(z-TEA_DOOR.hingeZ)<.28) {
    anchor.updateMatrixWorld(true);
    gltf.scene.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      o.skeleton.update();
      const count=o.geometry.attributes.position.count;
      for(let j=0;j<count;j++){
        o.getVertexPosition(j,vertex).applyMatrix4(o.matrixWorld);
        assert(Math.abs(vertex.x-2)<.32,"posed hair, skirt and limbs stay inside the validated corridor");
      }
    });
    posedSamples++;
  }
  if(prev>=TEA_DOOR.hingeZ&&z<TEA_DOOR.hingeZ){
    assert.equal(angle,Math.PI/2,"door fully open before entering");
    went=true;
  }
  if(went&&prev<TEA_DOOR.hingeZ&&z>=TEA_DOOR.hingeZ){
    assert.equal(angle,Math.PI/2,"door fully open on the way back");
    returned=true;
  }
  if(went&&!paused&&z < -2.93 && z > -3.1) {
    const before=anchor.position.clone();
    director.freezeSafe("chii");
    assert(anchor.position.equals(before));
    assert.equal(director.getResidentSnapshot("chii").phase,"walk","reduced motion resumes safely rather than losing the reservation");
    paused=true;
  }
  if(returned&&angle===0) break;
  prev=z;
}
assert(wait&&went&&closedInside&&returned&&paused,JSON.stringify({wait,went,closedInside,returned,paused}));
assert.equal(Math.abs(leaves[0].rotation.y),0,"returns to closed");
assert(posedSamples>=60);
v.dispose();
console.log("Tea-room door: desktop/mobile meshes, blocked closed, .32H clearance open, occupancy, cutaway, and Chii round trip in the default life director.");

// Mount the production cast with the four actual files; asset fetch is stubbed
// locally, not the renderer's state machine or the opening readiness logic.
const {mountOpeningCast}=await import("../client/src/openingCast.ts");
const full=buildVilla({manualViewAnimation:true,mobile:true});
full.setView("show");full.advanceView(performance.now()+500);
const originalFetch=globalThis.fetch, OriginalDate=globalThis.Date;
globalThis.fetch=async url=>{
  if(String(url).startsWith("blob:"))return originalFetch(url);
  const name=String(url).match(/\/(chii|gemini|gpt|grok)\.glb$/)?.[1];
  assert(name,"cast fetches only the four original models");
  return {ok:true,arrayBuffer:async()=>Uint8Array.from(fs.readFileSync(new URL("../assets/models/"+name+".glb",import.meta.url))).buffer};
};
globalThis.Date=class extends OriginalDate {
  constructor(...args){super(...(args.length?args:[2026,11,13,10,30]));}
};
const cast=mountOpeningCast(full.groups);
try {
  for(let i=0;cast.readyCount<4&&i<400;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(cast.readyCount,4);
  const cam=new T.PerspectiveCamera(52,1.4,.1,120);
  cam.position.set(-6,8,14);cam.lookAt(0,1.5,-.8);
  const opts={reduced:false,moving:false,phase:"day",view:"show",gptWorking:true};
  cast.releaseFirstFrame();
  const chii=full.group.getObjectByName("resident_chii");
  const leaf=full.group.getObjectByName(RESIDENT_DOOR_LEAF);
  let inside=false,outside=false,held=false;
  for(let i=0;i<3600;i++){
    cast.tick(cam,frame,opts);
    if(!inside && chii.position.z < -3.23){
      assert.equal(Math.abs(leaf.rotation.y),Math.PI/2);
      const before=chii.position.clone();
      for(let j=0;j<60;j++)cast.tick(cam,frame,{...opts,moving:true});
      assert(chii.position.equals(before),"orbit pauses the walk mid-passage");
      assert.equal(Math.abs(leaf.rotation.y),Math.PI/2,"orbit does not close the door mid-passage");
      inside=true;
    }
    if(inside && chii.position.z < -3.30 && leaf.rotation.y===0)held=true;
    if(held && chii.position.z > -2.60) {outside=true;break;}
  }
  assert(inside&&held&&outside,JSON.stringify({inside,held,outside,p:chii.position.toArray()}));
  console.log("Production opening cast (four real GLBs, mobile layout): door, orbit pause and return verified.");
} finally {
  cast.dispose();full.dispose();globalThis.fetch=originalFetch;globalThis.Date=OriginalDate;
}
