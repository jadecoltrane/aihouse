import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {PIANO_NOOK} from "../client/src/house/interiorAccents.ts";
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
const piano=find(2,"interior_french_upright"), bench=find(2,"interior_piano_bench");
const p=box(piano), s=box(bench);
assert(floorPlan(p,PIANO_NOOK.bodyBounds),"the upright stays in the east study footprint");
assert(floorPlan(s,PIANO_NOOK.benchBounds),"the bench stays in the east study footprint");
assert(Math.abs(p.min.y-FLOOR_Y.f2)<1e-5 && Math.abs(s.min.y-FLOOR_Y.f2)<1e-4,"both grounded on the second story floor");
assert(3.525-p.max.x>=.12,"piano clears the east window sill");
assert(s.min.x-(-.40)>=.80,"keep original 0.80H access at terrace door");
assert(s.min.x-1.38>=1.10 && s.max.z<=-1.35,"preserve original arrival space in front of lift");
assert(before(s,p) && p.max.z<-.98 && s.max.z< -1.30,"playable bench gap and clear bedroom entrance");
assert(piano.children.filter(o=>o.name==="piano_ivory_key").length===37);
assert(piano.children.some(o=>o.name==="piano_dark_key"));
assert(piano.children.some(o=>o.name==="piano_score"));
for(const [floor,name,cabinet] of [[1,"interior_entry_key_dish","entry"],[2,"interior_landing_letters","landing"]]){
 const bounds=box(find(floor,name)),top=furniture["furn_"+floor+"f"].getObjectByName("collection_cabinet_"+cabinet).getObjectByName("collection_cabinet_top");
 const t=box(top);
 assert(supports(t,bounds) && Math.abs(bounds.min.y-t.max.y)<1e-5,name+" stays on its actual supporting cabinet");
}
const reading=box(find(3,"interior_attic_reading_props"));
assert(Math.abs(reading.min.y-(FLOOR_Y.f3+.600))<.002 && reading.min.x>=3.14 && reading.max.x<=3.43
 && reading.min.z>=-2.545 && reading.max.z<=-1.355 && reading.max.y<FLOOR_Y.f3+.675,
 "attic props stay on shelf and below roof line");
const scene=buildVilla();
assert(scene.stats().drawCalls<=150,"default scene draw budget not exceeded");
scene.dispose();
console.log("Interior accents OK: east study piano/bench envelope, clear doors/aisles, supported props and static drawing budget.");
