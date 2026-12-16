import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch,malibuShore} from "../client/src/house/malibu.ts";
import {addIslandWalk,ISLAND_WALK,WALK_LENGTH,sampleIslandWalk,GARDEN_LINKS} from "../client/src/house/islandWalk.ts";
import {addVillageHomes} from "../client/src/house/malibuVillageHomes.ts";
import {BreathingLights} from "../client/src/house/breathingLights.ts";
const land=new PaintBatch(),night=new PaintBatch();
addIslandWalk(land,malibuShore);
addVillageHomes(land,night,()=>.016,new BreathingLights(night.p));
const mesh=land.mesh("walk_test",true);
mesh.updateMatrixWorld(true);
const height=(x,z)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(mesh,false)[0]?.point.y;
for(let d=0;d<WALK_LENGTH;d+=.075)for(const lane of [-.25,0,.25]){
 const {x,y,z}=sampleIslandWalk(d,lane),h=height(x,z);
 assert(Number.isFinite(h)&&Math.abs(h-y)<.025,"walk stays on pavement at "+d+" lane "+lane);
}
for(const [a,b,c,d] of GARDEN_LINKS)for(let i=1;i<20;i++)for(const v of [.12,.5,.88]){
 const u=i/20,pt=a.map((x,k)=>(1-u)*(x+(b[k]-x)*v)+u*(c[k]+(d[k]-c[k])*v));
 assert(Math.abs(height(pt[0],pt[2])-pt[1])<.005,"continuous gate or pool connector");
}
for(let i=0;i<ISLAND_WALK.length;i++){
 const a=ISLAND_WALK[i],b=ISLAND_WALK[(i+1)%ISLAND_WALK.length];
 assert(Math.hypot(a[0]-b[0],a[2]-b[2])>.0001);
}
mesh.geometry.dispose();mesh.material.dispose();
console.log("Closed walking loop, continuous garden branches and shared north promenade.");
