import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {createMaterials} from "../client/src/house/materials.ts";
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
const screen=villa.groups.part_2f_int.getObjectByName("study_halfwall_cutaway");
assert(screen?.children.length,"only short study divider gets a new visibility state");
const show=(mode)=>{
 villa.setView(mode);
 villa.advanceView(performance.now()+550);
 villa.group.updateMatrixWorld(true);
};
show("show");
assert(screen.visible);
const full=new T.Box3().setFromObject(screen,true);
assert(Math.abs(full.max.y-full.min.y-1.1)<.00002,"original full-height partition");
for(const mode of ["daily","open","f2"]){show(mode);assert(!screen.visible,mode);}
show("show");assert(screen.visible,"toggle restores partition");
const box=o=>new T.Box3().setFromObject(o,true);
const mats=createMaterials(2,true);
const f=buildFurniture(mats,{fullCollection:true}).groups.furn_2f;
const table=f.getObjectByName("collection_table_terrace").getObjectByName("collection_tabletop");
const tea=f.getObjectByName("viewing_terrace_tea");
f.updateMatrixWorld(true);
const a=box(tea),b=box(table);
assert(Math.abs(a.min.y-b.max.y)<.00002,"tea set sits directly on the existing bistro top");
for(const x of [a.min.x,a.max.x])for(const z of [a.min.z,a.max.z])
 assert(new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0)).intersectObject(table).length>0,
  "tea set footprint inside dining surface");
const courtyard=buildCourtyard(mats,true).courtyard;
const bench=courtyard.getObjectByName("collection_garden_bench");
const book=bench.getObjectByName("viewing_garden_reading_book");
courtyard.updateMatrixWorld(true);
assert(Math.abs(box(book).min.y-.434)<.00002,"book rests on existing bench cushion");
assert(box(book).min.x>bench.position.x+.38,"book keeps center seating free");
const water=villa.group.getObjectByName("malibu_sea_and_pool_batch").material;
const glow=villa.group.getObjectByName("malibu_night_accents");
assert(glow&&!glow.visible,"no coastal accent draw at initialization");
villa.setPhase("night");assert(water.color.r<.15&&glow.visible,"water darkens but accent lighting switches on");
villa.setPhase("day");assert.equal(water.color.r,1,"daylight water color restored");assert(!glow.visible,"night accents do not add daytime draw work");
const stats=villa.stats();
assert(stats.drawCalls<=150&&stats.triangles<=300000);
console.log("Spectator view OK: cut-only short partition, exact full-view geometry and existing supported terrace/yard props.",stats);
villa.dispose();
