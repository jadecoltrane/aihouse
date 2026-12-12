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
assert(h(...M.lighthouse)>12.3,"striped lighthouse on the offshore ridge");
for(const k of ["ice","surf","truck"]){
  const {x,z}=SHOP_PLAZA[k];
  assert(h(x,z)>.6 && h(x,z)<2.6,"retail features stay human scale");
}
for(const [x,z] of [[-4.45,13.5],[-4.41,15.40],[.55,9.5],[8.4,10.7]]){
  const pathY=h(x,z);
  assert(pathY>.03&&pathY<.066,"original walking paths stay clear past shops");
}
for(const [x,z] of [[-6.15,-12.4],[-1.82,-14.04],[4.35,-12.58]]){
  assert(h(x,z)>1.35 && h(x,z)<2.3,"three grounded cottage roofs are visible, below the main villa");
  assert(Math.hypot(x,z)<malibuShore(Math.atan2(z,x)),"each cottage is on land");
}
assert(near(h(7.15,-8.95),.039,.012)&&near(h(10.87,-.30),.039,.012),"cottages' sandy path joins the pool side");
villa.setPhase("night");
assert(night.visible && h(...p(1.05,-.77),[night])>.47,"light accents reach the pier at night");
villa.setPhase("day");assert(!night.visible,"accent batch not rendered by day");
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls===150,"no extra draw batch and static cap respected");
console.log("Village OK: pier/promenade/boat on water, lighthouse, three shops and cottages, clear old routes, phase toggle",villa.stats());
villa.dispose();
