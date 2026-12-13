import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {PIANO_NOOK} from "../client/src/house/pianoLayout.ts";
import {FURNITURE_CATALOG,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";

globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const box=o=>new T.Box3().setFromObject(o,true);
const furniture=buildFurniture(createMaterials(2),{fullCollection:true}).groups;
for(const floor of Object.values(furniture))floor.updateMatrixWorld(true);
const find=(f,name)=>{
 const g=furniture["furn_"+f+"f"].getObjectByName(name);
 assert(g,name+" must exist in full collection");
 g.traverse(o=>{assert(!o.isLight&&!o.castShadow,name+" must remain a static, unlit prop");});
 return g;
};
const supports=(b,p)=>p.min.x>=b.min.x-1e-6&&p.max.x<=b.max.x+1e-6&&p.min.z>=b.min.z-1e-6&&p.max.z<=b.max.z+1e-6;
const floorPlan=(box,r)=>supports({min:{x:r.x0,z:r.z0},max:{x:r.x1,z:r.z1}},box);
const before=(a,b)=>a.max.x < b.min.x - 1e-6;
const piano=find(2,"interior_french_baby_grand"), bench=find(2,"interior_piano_bench");
const p=box(piano), s=box(bench);
assert(floorPlan(p,PIANO_NOOK.bodyBounds),"the baby grand stays in the east study footprint");
assert(floorPlan(s,PIANO_NOOK.benchBounds),"the bench stays in the east study footprint");
assert(Math.abs(p.min.y-FLOOR_Y.f2)<1e-5 && Math.abs(s.min.y-FLOOR_Y.f2)<1e-4,"both grounded on the second story floor");
assert(3.525-p.max.x>=.11,"piano clears the east window sill");
assert(s.min.x-1.38>=.75 && s.max.z<=-1.35,"preserve at least .75H between lift lobby and nearest piano furniture");
assert(before(s,p) && p.max.z<-.98 && s.max.z< -1.30,"playable bench gap and clear bedroom entrance");
assert.equal(piano.children.filter(o=>o.name==="piano_ivory_key").length,37);
assert.equal(piano.children.filter(o=>o.name==="piano_pedal").length,3);
assert.equal(piano.children.filter(o=>o.name==="piano_string").length,17);
assert(piano.children.some(o=>o.name==="piano_dark_key"));
assert(piano.getObjectByName("piano_gold_lid_prop") && piano.getObjectByName("piano_score"));
const slot=seatsOf("study_baby_grand")[0];
const cushion=box(bench.getObjectByName("piano_bench_blush_cushion"));
const keyboard=piano.getObjectByName("piano_keyboard_target").getWorldPosition(new T.Vector3());
const seat=new T.Vector3(slot.seatTarget.x,slot.seatTarget.y,slot.seatTarget.z);
const fromBench=keyboard.clone().sub(seat).setY(0).normalize();
const facing=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),seatRotation(slot));
assert(fromBench.dot(facing)>.999,"slot faces the actual keyboard");
assert(Math.abs(cushion.max.y-seat.y)<1e-5 && supports(cushion,{min:seat,max:seat}),"slot sits at cushion center");
const blockers=FURNITURE_CATALOG.filter(o=>o.blocking&&o.floor===2);
for(let i=0;i<=20;i++){
 // From the lift exit's clear east-side lane into the piano approach; keep a .10H radius lane.
 const t=i/20, x=1.55+(slot.x-1.55)*t,z=-1.27+(slot.z+1.27)*t;
 assert(!blockers.some(({footprint:r})=>x+.10>r.x0&&x-.10<r.x1&&z+.10>r.z0&&z-.10<r.z1),"piano route stays clear");
}
const rug=box(find(2,"interior_piano_cream_rug"));
assert(rug.min.y>=FLOOR_Y.f2-1e-6&&rug.max.y<=FLOOR_Y.f2+.008,"flat rug doesn't block walking");
find(2,"interior_piano_floor_lamp");
const scene=buildVilla();
assert(scene.stats().drawCalls<=150,"baby grand leaves room in default scene draw budget");
scene.dispose();
console.log("Baby grand: cabinet, keys, three pedals, flush rug, actual seat/keyboard targets, clear route, and static budget checked.");
