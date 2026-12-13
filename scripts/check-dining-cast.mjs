// Run with Bun. Decode the actual meshopt models and tracks, stubbing just browser
// image decoding; the application WebGL test covers material appearance.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { mountSharedGptFigure } from "../client/src/sharedGptFigure.ts";
import { mountDiningCast } from "../client/src/diningCast.ts";
import { seatsOf, seatRotation } from "../client/src/house/furnitureConfig.ts";
import { ROUND_DINING } from "../client/src/house/firstFloorLayout.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const original=globalThis.fetch;
const requests=[];
let blocked=false,activeRequests=0,peakRequests=0;
globalThis.fetch=async(url,opts)=>{
  const path=String(url);
  if(!path.startsWith("https://raw.githubusercontent.com/"))return original(url,opts);
  assert.match(path,/\/jadecoltrane\/aihouse\/[0-9a-f]{40}\/assets\/dining-cast\/v1\/[a-z.-]+$/);
  const name=path.split("/").pop();
  requests.push(name);
  assert.equal(opts.cache,"force-cache");
  activeRequests++;
  peakRequests=Math.max(peakRequests,activeRequests);
  await Bun.sleep(2);
  activeRequests--;
  if(blocked)return new Response(null,{status:404});
  return new Response(await readFile(new URL("../assets/dining-cast/v1/"+name,import.meta.url)));
};
const floor=new T.Group();floor.position.y=FLOOR_Y.f1;
const camera=new T.PerspectiveCamera(44,.52,1.5,100);
camera.position.set(4,7,-17);camera.lookAt(0,3.4,0);
let cast=mountDiningCast(floor);
const tick=(view="open",working=false,moving=false,reduced=false)=>cast.tick(camera,view,working,moving,reduced,.1);
for(let i=0;i<20;i++){
  for(const view of ["coast","show","f2","f3","studio"])tick(view);
  tick("daily",false,true);
}
camera.lookAt(0,10,-90);
for(let i=0;i<20;i++)tick();
for(let i=0;i<100&&requests.length<7;i++)await Bun.sleep(5);
assert.equal(requests.length,7,"start downloading without a table zoom");
assert.equal(requests[0],"gemini.glb");
assert.equal(peakRequests,2,"bounded download queue");
assert.equal(floor.getObjectByName("round_dining_cast").children.length,0,"no offscreen decode");
camera.lookAt(0,3.4,0);
const root=floor.getObjectByName("round_dining_cast");
for(let i=0;i<500&&root.children.length<4;i++){
  tick("daily",false,false,true);
  await Bun.sleep(10);
}
tick("daily",false,false,true);
assert.equal(root.children.length,4,requests.join(","));
assert.equal(requests.length,7,"do not redownload warm seats");
assert(cast.claimsGpt());
tick("show",false,false,true);
assert(root.visible&&root.children.length===4,"glass exterior can show residents without a floor jump");
tick("coast");
assert(!root.visible);
tick("daily",false,false,true);
for(const seat of ROUND_DINING.seats){
  const actor=root.getObjectByName("dining_"+seat.member);
  const slot=seatsOf("dining_table").find(s=>s.id===seat.id);
  assert(actor.visible);
  assert(actor.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(slot.x,slot.y,slot.z))<1e-6);
  assert.equal(actor.rotation.y,seatRotation(slot));
  assert.equal(!!actor.getObjectByName("RoundSalonTeaLiftProp"),seat.member!=="gpt");
}
const actions=new Set(),origUpdate=T.AnimationMixer.prototype.update;
let running=0;
T.AnimationMixer.prototype.update=function(dt){
  const result=origUpdate.call(this,dt);
  if(dt>0){
    for(const a of this._actions)if(a.isRunning()){
      running++;
      actions.add(this.getRoot().parent.name+":"+a.getClip().name);
    }
  }
  return result;
};
for(let i=0;i<340;i++){running=0;tick();assert(running<=1);}
assert.deepEqual([...actions],["dining_chii:RoundSalonTeaLift","dining_gpt:SalonDiningObserve",
  "dining_gemini:RoundSalonTeaLift","dining_grok:RoundSalonTeaLift"]);
running=0;
for(let i=0;i<50;i++)tick("f1",true,false,true);
assert.equal(running,0);
assert(!root.getObjectByName("dining_gpt").visible);
tick("f1");
assert(root.getObjectByName("dining_gpt").visible);
tick("f2");
assert(!root.visible&&!cast.claimsGpt());
cast.dispose();
assert.equal(floor.children.length,0);
T.AnimationMixer.prototype.update=origUpdate;
blocked=true;
cast=mountDiningCast(floor);
for(let i=0;i<60;i++){tick();await Bun.sleep(1);}
assert.equal(requests.length,14,"asset errors back off for each seat");
assert(!cast.claimsGpt(),"unavailable stage leaves the original 2F GPT available");
cast.dispose();
console.log("Dining cast OK: 4 fitted models, 3 cup tracks, observation, serial turns, visibility, reduced motion, load failure");

// Exercise the actual batched chair, not an unmerged furniture fixture.
await import("./canvas-stub.mjs");
const {buildVilla}=await import("../client/src/house/index.ts");
const villa=buildVilla({manualViewAnimation:true}),f1=villa.groups.furn_1f;
const chair=f1.getObjectByName("salon_chair_gemini");
assert(chair?.children.length);
const parked=chair.position.clone();
blocked=false;
for(const reduced of [false,true]){
  cast=mountDiningCast(f1);
  const frame=(view="daily",working=false,moving=false)=>cast.tick(camera,view,working,moving,reduced,1/50);
  for(let i=0;i<300&&!f1.getObjectByName("dining_gemini");i++){frame();await Bun.sleep(8);}
  frame();
  const actor=f1.getObjectByName("dining_gemini"),walk=actor.getObjectByName("Promenade");
  const hip=actor.getObjectByName("Hip"),cup=actor.getObjectByName("RoundSalonTeaLiftProp");
  const world=o=>o.getWorldPosition(new T.Vector3());
  const fixedCup=world(cup);
  assert(actor.visible&&walk&&hip);
  if(!reduced){
    assert(world(hip).x>.85&&world(hip).z>.80,"begins standing in the aisle, not in the chair");
    const marker=[452,412],shoes=["Body_3","Body_5"].map(name=>actor.getObjectByName(name));
    let stanceBase,step=-1,maxDrift=0,peak=0;
    for(let i=2;i<541;i++){
      if(i===105){
        const before=world(hip);
        for(let j=0;j<10;j++){frame("f2");frame("open",false,true);}
        assert(before.distanceTo(world(hip))<1e-6,"pause when hidden or moving");
      }
      frame("f1",i>80&&i<200);
      peak=Math.max(peak,chair.position.distanceTo(parked));
      assert(world(cup).distanceTo(fixedCup)<1e-6,"cup never follows the walker");
      const k=Math.floor((8.51-i/50)/.37);
      if(k>=0){
        const side=1-k%2,shoe=shoes[side];
        actor.updateMatrixWorld(true);
        const p=shoe.getVertexPosition(marker[side],new T.Vector3()).applyMatrix4(shoe.matrixWorld);
        p.y=0;
        if(k!==step){stanceBase=p;step=k;}
        maxDrift=Math.max(maxDrift,p.distanceTo(stanceBase));
      }
    }
    assert(peak>.069&&peak<=.070001);
    assert(maxDrift<.0007,"support sole drift "+maxDrift);
  }
  assert(walk.position.length()<1e-6&&parked.distanceTo(chair.position)<1e-6);
  assert(world(hip).y<FLOOR_Y.f1+.38,"ends in the original seated pose");
  for(let i=0;i<250&&f1.getObjectByName("round_dining_cast").children.length<4;i++){frame();await Bun.sleep(5);}
  assert.equal(f1.getObjectByName("round_dining_cast").children.length,4);
  const played=[];
  let current,exitFrames=0,held=false,peak=0,aisle=false;
  T.AnimationMixer.prototype.update=function(dt){
    const result=origUpdate.call(this,dt);
    for(const a of this._actions)if(dt>0&&a.isRunning()&&a!==current){
      current=a;
      played.push([this.getRoot().parent.name,a.getClip().name]);
    }
    return result;
  };
  for(let i=0;i<4900;i++){
    const last=world(hip);
    frame("f1");
    if(reduced){assert(world(hip).distanceTo(last)<1e-6);continue;}
    assert(world(hip).distanceTo(last)<.026,"no teleport during exit or return");
    if(current?.getClip().name!=="GeminiDeparture")continue;
    exitFrames++;
    assert(world(cup).distanceTo(fixedCup)<1e-6);
    peak=Math.max(peak,parked.distanceTo(chair.position));
    if(exitFrames===100){
      const before=world(hip);
      for(let j=0;j<12;++j){frame("f2");frame("f1",false,true);}
      held=world(hip).distanceTo(before)<1e-6;
    }
    if(world(hip).x>.85&&world(hip).z>.8){
      assert(parked.distanceTo(chair.position)<1e-6);
      aisle=true;
    }
  }
  T.AnimationMixer.prototype.update=origUpdate;
  if(reduced)assert.equal(played.length,0);
  else{
    const index=played.findIndex(([,name])=>name==="GeminiDeparture");
    assert(index>=4&&played.slice(0,index).some(([owner,name])=>owner==="dining_gemini"&&name==="RoundSalonTeaLift"));
    assert.equal(played.filter(([,name])=>name==="GeminiDeparture").length,1);
    assert.equal(played[index+1][1],"GeminiArrival");
    assert(played.slice(index+2).some(([,name])=>name==="RoundSalonTeaLift"));
    assert(held&&aisle&&peak>.069&&peak<=.070001&&exitFrames>=710);
    assert(walk.position.length()<1e-6&&parked.distanceTo(chair.position)<1e-6);
  }
  cast.dispose();
}
// Grok can start the disjoint south approach while Gemini uses the other
// aisle. Neither hides while waiting for the other chair to settle.
{
  const grokChair=f1.getObjectByName("salon_chair_grok");
  assert(grokChair?.children.length);
  const grokPark=grokChair.position.clone();
  let grokMoved=0, simultaneous=false, held=false, stopped=false;
  cast=mountDiningCast(f1);
  const drive=(reduced=false)=>cast.tick(camera,"f1",false,false,reduced,1/50);
  for(let i=0;i<900;i++){
    drive();
    const g=grokChair.position.distanceTo(grokPark);
    grokMoved=Math.max(grokMoved,g);
    if(g>.005&&chair.position.distanceTo(parked)>.005)simultaneous=true;
    const body=f1.getObjectByName("dining_grok");
    if(body&&!held){
      assert(body.visible,"Grok renders on the first frame after decode");
      held=true;
    }
    if(grokMoved>.06&&g<1e-6&&chair.position.distanceTo(parked)<1e-6){stopped=true;break;}
    if(!held||!f1.getObjectByName("dining_gpt"))await Bun.sleep(3);
  }
  assert(held&&simultaneous&&stopped&&grokMoved>.285&&grokMoved<=.290001);
  assert(f1.getObjectByName("dining_grok").getObjectByName("Promenade").position.length()<1e-6);
  drive(true);cast.dispose();
  assert(grokChair.position.distanceTo(grokPark)<1e-6&&chair.position.distanceTo(parked)<1e-6);
}
villa.dispose();
console.log("Gemini departure and two grounded arrivals OK: independent chairs, fixed cups, park and reduced motion.");


// The visible desk gets priority over the waiting dining downloads. Disposing
// the room aborts both in-flight bodies and suppresses every queued request.
await Bun.sleep(60);
const starts=[];
let inFlight=0,highWater=0;
globalThis.fetch=async(url,opts)=>{
  starts.push(String(url).split("/assets/")[1]);
  highWater=Math.max(highWater,++inFlight); const first=starts.length===1;
  return {ok:true,arrayBuffer:()=>new Promise((_,reject)=>{
    const finish=()=>{inFlight--;reject(Error("simulated failure"));};
    if(first){setTimeout(finish,12);return;}
    opts.signal.addEventListener("abort",finish,{once:true});
  })};
};
const warm=mountDiningCast(floor);
await Bun.sleep(2);
const upstairs=mountSharedGptFigure(new T.Group(),()=>true,()=>{});
camera.lookAt(0,10,-90);
upstairs.tick(.05,true,"night",camera);
assert.equal(starts.length,2);
camera.lookAt(0,3.4,0);
upstairs.tick(.05,true,"night",camera);
await Bun.sleep(20);
assert.equal(starts[2],"models/gpt.glb");
assert.equal(highWater,2);
warm.dispose();
upstairs.dispose();
await Bun.sleep(8);
assert.equal(inFlight,0);
assert.equal(starts.length,3);
console.log("Actor network OK: eager prefetch, shared maximum of 2, desk priority, abort on unmount");
