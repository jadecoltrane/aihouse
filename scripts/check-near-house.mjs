import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {porchAccents,verandaAccents,terraceAccents} from "../client/src/house/nearHouse.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {seatsOf} from "../client/src/house/furnitureConfig.ts";

const m=createMaterials(2);
const box=o=>new T.Box3().setFromObject(o,true);
const near=(a,b,t=.001)=>Math.abs(a-b)<t;
const floor=(b,y)=>assert(near(b.min.y,y),`contact ${b.min.y} != ${y}`);
const porch=porchAccents(m), perch=porch.getObjectByName("near_house_shoe_bench"),
  umbrellas=porch.getObjectByName("near_house_umbrella_stand");
porch.updateMatrixWorld(true);
const b=box(perch), u=box(umbrellas);
floor(b,.45);floor(u,.45);
assert(b.min.x>=-.25 && b.max.x<.025-.02 && b.min.z>=2.975 && b.max.z<=3.64,"perch inside platform, clear of main door and porch column");
assert(u.min.x>1.075+.03 && u.max.x<=1.35 && u.min.z>=2.975 && u.max.z<3.39,"umbrella stand on slab outside main door swing");
const veranda=verandaAccents(m), w=box(veranda);
floor(w,.45);
assert(w.min.x-(-4.87)>.90,"full through-strip of at least .90H outside bench");
assert(w.max.x<=-3.675-.012 && w.min.z>=-2.95 && w.max.z<-1.22,"west bench stays on deck and clear of door frame");
const close=terraceAccents(m);
close.updateMatrixWorld(true);
const chair=close.getObjectByName("near_house_wicker_chair"), table=close.getObjectByName("near_house_terrace_side_table");
for(const item of [chair,table]){
 const bb=box(item);floor(bb,0);
 for(const x of [bb.min.x,bb.max.x])for(const z of [bb.min.z,bb.max.z]){
   assert(x>-3.6 && x<-1.73 && z>.475 && Math.hypot(x+1.2,z-.5)<2.38,"terrace furniture inside curved slab");
 }
 assert(bb.max.z<.99,"furniture clear of existing bistro and glass door crossing");
}
const tray=table.getObjectByName("near_house_stone_tray"), lamp=table.getObjectByName("near_house_terrace_lamp");
assert(near(box(tray).max.y,box(lamp).min.y),"lamp rests on stone tray");
const outdoors=buildCourtyard(m,true).courtyard;
assert(outdoors.getObjectByName(porch.name)&&outdoors.getObjectByName(veranda.name));
const upstairs=buildFurniture(m,{fullCollection:true}).groups.furn_2f;
assert(upstairs.getObjectByName(close.name));
upstairs.updateMatrixWorld(true);
assert.equal(close.children.filter(o=>o.material===m.lampWarm).length,10,"one warm pearl per bay");
const slab=buildShell(m).slab_2f;
slab.updateMatrixWorld(true);
const down=new T.Raycaster(new T.Vector3(-2.25,4,1.65),new T.Vector3(0,-1,0));
const hits=down.intersectObject(slab,true);
assert.equal(hits.length,1,"single bistro floor surface");
assert.equal(hits[0].object.material.map.name,"balcony_cream_rosettes");
assert(near(hits[0].point.y,upstairs.position.y));
assert.equal(new T.Raycaster(new T.Vector3(-2.25,2,1.65),new T.Vector3(0,1,0))
 .intersectObject(slab,true)[0].object.material,m.terraceFloor,"unchanged glasshouse ceiling");
for (const [i,s] of seatsOf("terrace_bistro_table").entries()){
 const node=upstairs.getObjectByName("collection_outdoor_terrace_"+s.id);
 assert(near(box(node.getObjectByName("collection_outdoor_seat")).max.y,upstairs.position.y+s.seatHeight),"cushion height");
 floor(box(node),upstairs.position.y);
 assert(node,`terrace slot ${i}`);assert(near(node.position.x,s.x)&&near(node.position.z,s.z));
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla();
assert(v.stats().drawCalls<=150 && v.stats().triangles<300000);
v.dispose();
console.log("Porch, veranda and terrace OK: furniture feet and tray contact, doors and veranda aisle open, existing bistro slots preserved.");
