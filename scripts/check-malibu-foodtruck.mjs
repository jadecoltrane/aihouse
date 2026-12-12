import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch} from "../client/src/house/malibu.ts";
import {addVillageShops,SHOP_PLAZA} from "../client/src/house/malibuVillageShops.ts";
const {x,z,wheelBase}=SHOP_PLAZA.truck;
assert.deepEqual([x,z,wheelBase],[-1.54,13.45,1.62],"original parking bay");
const day=new PaintBatch(),night=new PaintBatch();
addVillageShops(day,night);
const body=day.mesh("shops",true),lamps=night.mesh("accents",false);
const surface=(m,u,v)=>new T.Raycaster(new T.Vector3(x+u,3,z+v),new T.Vector3(0,-1,0))
  .intersectObject(m,false)[0]?.point.y;
const windowZ=(m,u,h)=>new T.Raycaster(new T.Vector3(x+u,h,z-1),new T.Vector3(0,0,1),0,1)
  .intersectObject(m,false)[0]?.point.z-z;
assert(surface(body,-.32,0)>1.93&&surface(body,-.32,0)<1.97,"roof badge");
for(let i=0;i<13;i++)assert(surface(body,-.32+(i-6)*.111,-.743)>1.32,"seamless canopy");
assert(surface(body,-.32,-.87)===undefined,"no canopy overshoot");
for(const side of [-1,1])for(const axle of [-1,1]){
  const u=-.02+axle*wheelBase/2;
  const wheel=new T.Raycaster(new T.Vector3(x+u,.249,z+side),new T.Vector3(0,0,-side))
    .intersectObject(body,false)[0];
  assert(Math.abs(wheel.point.z-z)>.55,"outward-facing wheel trim");
}
assert(windowZ(body,-.752,.951)<-.675,"cupcake sits in front of window");
assert(windowZ(lamps,-.23,1.121)<-.504,"lit counter");
assert(windowZ(lamps,-.32,1.737)<-.058,"heart sign");
console.log("Food truck: original bay, canopy, four wheels, display and night sign OK");
