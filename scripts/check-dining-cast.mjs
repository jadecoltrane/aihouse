// Run with Bun. Decode the actual meshopt models and tracks, stubbing just browser
// image decoding; the application WebGL test covers material appearance.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { mountDiningCast } from "../client/src/diningCast.ts";
import { seatsOf, seatRotation } from "../client/src/house/furnitureConfig.ts";
import { ROUND_DINING } from "../client/src/house/firstFloorLayout.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const original=globalThis.fetch;
const requests=[];
let blocked=false;
globalThis.fetch=async(url,opts)=>{
  const path=String(url);
  if(!path.startsWith("https://raw.githubusercontent.com/"))return original(url,opts);
  assert.match(path,/\/jadecoltrane\/aihouse\/[0-9a-f]{40}\/assets\/dining-cast\/v1\/[a-z.-]+$/);
  const name=path.split("/").pop();
  requests.push(name);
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
assert.equal(requests.length,0,"no startup fetch when outside, moving or offscreen");
camera.lookAt(0,3.4,0);
const root=floor.getObjectByName("round_dining_cast");
for(let i=0;i<500&&root.children.length<4;i++){
  tick("daily",false,false,true);
  await Bun.sleep(10);
}
tick("daily",false,false,true);
assert.equal(root.children.length,4,requests.join(","));
assert.equal(requests.length,8);
assert(cast.claimsGpt());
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
assert.equal(requests.length,9,"single stage error backs off for the full cast");
assert(!cast.claimsGpt(),"unavailable stage leaves the original 2F GPT available");
cast.dispose();
console.log("Dining cast OK: 4 fitted models, 3 cup tracks, observation, serial turns, visibility, reduced motion, load failure");
