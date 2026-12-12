import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {FLOOR_Y,WINDOWS} from "../client/src/house/villaConfig.ts";

globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const {groups}=buildFurniture(createMaterials(2),{fullCollection:true});
const {furn_2f:studio,furn_3f:attic}=groups;
for(const g of [studio,attic])g.updateMatrixWorld(true);
const box=o=>new T.Box3().setFromObject(o,true);
const named=(root,name)=>{
 const node=root.getObjectByName(name);
 assert(node,name);return node;
};
const cases=["studio_compact_arch_shelf","studio_low_cream_storage","study_low_cream_storage"].map(n=>named(studio,n));
let displayed=0;
for(const g of cases)g.traverse(m=>{if(m.name==="quiet_display_book")displayed++;});
assert.equal(displayed,14);
const outer=box(cases[0]), lows=cases.slice(1).map(box);
assert([outer,...lows].every(b=>Math.abs(b.min.y-FLOOR_Y.f2)<1e-5),"all cabinetry sits on the floor");
const northWindows=WINDOWS.filter(w=>w.wall==="n2");
for(const b of [outer,lows[0]])for(const w of northWindows){
 if(b.max.x<=w.center-w.width/2 || b.min.x>=w.center+w.width/2)continue;
 assert(b.max.y<w.sillY,"new furniture must stay below the actual window opening");
}
assert(outer.max.y<FLOOR_Y.f2+1.24 && lows.every(b=>b.max.y<FLOOR_Y.f2+.48));
assert(named(studio,"interior_french_upright"));assert(named(studio,"interior_piano_bench"));
const bench=named(attic,"collection_cabinet_attic_bench"), cushion=named(attic,"attic_window_seat_cushions");
assert.equal(bench.parent,attic,"the window seat can't vanish with a cutaway wall");
const b=box(bench),c=box(cushion);
assert(Math.abs(b.max.y-c.min.y)<.0001);
assert(c.min.x>=b.min.x && c.max.x<=b.max.x && c.min.z>=b.min.z && c.max.z<=b.max.z);
assert(b.min.z>=2.40 && b.max.z<2.79 && b.min.x>=1.44 && b.max.x<=2.31);
const rug=named(attic,"interior_rug_tea"),r=box(rug);
assert(rug.position.y<=.004 && r.max.z<b.min.z && r.min.z>1.78);
for(const who of ["gpt","grok"]){
 const lamp=named(attic,"attic_bedside_lamp_"+who),b=box(lamp);
 lamp.traverse(o=>{
   assert(!o.isLight&&!o.castShadow);
   if(o.isMesh)assert.equal(o.material.emissive?.getHex()??0,0);
 });
 assert(Math.abs(b.min.y-FLOOR_Y.f3-.412)<.0001 && b.max.y<FLOOR_Y.f3+.600);
}
for(const who of ["gpt","grok"]){
 const bed=named(attic,"collection_bed_"+who);
 assert(Math.abs(box(named(bed,"collection_sleep_surface")).max.y-FLOOR_Y.f3-.36)<1e-5);
}
const scene=buildVilla();assert(scene.stats().drawCalls<=150);scene.dispose();
console.log("Cozy rooms OK: airy 2F shelf groups, no blocked windows, warm unlit 3F shades, grounded seat/rug and unchanged beds.");
