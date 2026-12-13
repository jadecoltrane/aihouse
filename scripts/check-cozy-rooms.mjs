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
assert(named(studio,"interior_french_baby_grand"));assert(named(studio,"interior_piano_bench"));
const bench=named(attic,"collection_cabinet_attic_bench");
assert.equal(bench.parent,attic,"the window cabinet can't vanish with a cutaway wall");
const b=box(bench);
assert(b.min.z>=2.40 && b.max.z<2.79 && b.min.x>=1.44 && b.max.x<=2.31);
for(const id of ["attic_sakura_bouquet","attic_ceramic_rabbit","attic_window_lamp"]){
 const prop=box(named(attic,id));
 assert(Math.abs(b.max.y-prop.min.y)<.0001,id+" must sit on cabinet top");
 assert(prop.min.x>=b.min.x && prop.max.x<=b.max.x && prop.min.z>=b.min.z && prop.max.z<=b.max.z);
}
const rug=named(attic,"attic_single_pile_rug"),r=box(rug);
assert(r.min.y>=FLOOR_Y.f3 && r.max.y<=FLOOR_Y.f3+.016 && r.max.z<b.min.z);
assert(r.min.x>1.0 && r.max.x<2.70 && r.max.z-r.min.z>1.99);
for(const i of [0,1]){
 const p=box(named(attic,"attic_floor_cushion_"+i));
 assert(Math.abs(p.min.y-r.max.y)<.002 && p.min.x>=r.min.x && p.max.x<=r.max.x && p.min.z>=r.min.z && p.max.z<=r.max.z);
}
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
console.log("Cozy rooms OK: airy 2F shelf groups, no blocked windows, warm unlit 3F shades, supported round-window vignettes and recessed rug and unchanged beds.");
