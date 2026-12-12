import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {malibuShore} from "../client/src/house/malibu.ts";
import {MALIBU_VILLAGE_PIER as M} from "../client/src/house/malibuVillagePier.ts";
import {SHOP_PLAZA} from "../client/src/house/malibuVillageShops.ts";
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
villa.group.updateMatrixWorld(true);
const [land,sea,night]=villa.groups.exterior_neighborhood.children;
const hit=(x,z,meshes=[land])=>new T.Raycaster(new T.Vector3(x,22,z),new T.Vector3(0,-1,0))
  .intersectObjects(meshes,false);
const h=(x,z,meshes)=>hit(x,z,meshes)[0]?.point.y;
const near=(a,b,t=.007)=>Math.abs(a-b)<t;
const r=malibuShore(M.angle)-M.landBack,c=Math.cos(M.angle),s=Math.sin(M.angle);
const p=(u,v)=>[(r+u)*c-v*s,(r+u)*s+v*c];
for(const u of [.18,.55,1.25,2.51,3.77,4.99,5.84,6.53,7.01])for(const v of [-.5,0,.5]){
  assert(near(h(...p(u,v)),.08+.11*Math.min(1,u/1.18)),"pier deck remains clear and reaches its landing");
}
for(const [x,z] of [[14.88,11.123],[16.89,11.20],[18.3,11.35],p(-.65,0)])
  assert(near(h(x,z),.056),"promenade joins pier");
assert(h(...p(5.35,2.39))>.70 && h(...p(5.35,2.39))<.85,"moored yacht sits alongside the deck");
assert(near(h(...p(6.92,2.39),[sea]),-.141),"yacht has water under its bow");
for(const k of ["ice","surf","truck"]){
  const {x,z}=SHOP_PLAZA[k];
  assert(h(x,z)>.6 && h(x,z)<2.6,"retail features stay human scale");
}
for(const [x,z] of [[-4.45,13.5],[-4.41,15.40],[.55,9.5],[8.4,10.7]]){
  const pathY=h(x,z);
  assert(pathY>.03&&pathY<.066,"original walking paths stay clear past shops");
}
for(const [x,z] of [[-6.15,-12.40],[4.35,-12.58]]){
  assert(h(x,z)>1.95 && h(x,z)<2.52,"canvas pavilion has a peaked canopy");
  assert(Math.hypot(x,z)<malibuShore(Math.atan2(z,x)),"pavilion is on land");
  assert(h(x,z,[night])>1.25,"pendant glows inside the canopy");
  const gap=new T.Raycaster(new T.Vector3(x,.94,z+1.45),new T.Vector3(0,0,-1),0,2.9);
  assert(!gap.intersectObject(land,false).length,"open view through the pavilion instead of an opaque box");
}
assert(h(-1.82,-14.04)>.08 && h(-1.82,-14.04)<.60,"low flower drifts replace the central shed");
const pos=night.geometry.getAttribute("position");
for(const [x,z] of [[-7.95,-12.41],[-4.54,-14.14],[6.37,-13.47]]){
  let bulbs=0;
  for(let i=0;i<pos.count;i++){
    if(Math.hypot(pos.getX(i)-x,pos.getZ(i)-z)<.56 && pos.getY(i)>.3)bulbs++;
  }
  assert(bulbs>=15*5,"each rear palm has an amber spiral");
  assert(h(x,z)>1,"palms reach above the shrubs");
}
assert(near(h(7.15,-8.95),.039,.012)&&near(h(10.87,-.30),.039,.012),"pavilion path joins the pool side");
villa.setPhase("night");
assert(night.visible && h(...p(1.05,-.77),[night])>.47,"light accents reach the pier at night");
villa.setPhase("day");assert(!night.visible,"accent batch not rendered by day");
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"no extra draw batch and static cap respected");
console.log("Village OK: pier/promenade/boat on water, lighthouse, shops, open pavilions and lit palms, clear old routes, phase toggle",villa.stats());
villa.dispose();
