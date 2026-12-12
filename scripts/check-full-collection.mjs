import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {LIVING_SALON,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
const m=createMaterials(2), g=buildFurniture(m,{fullCollection:true}).groups;
for(const x of Object.values(g))x.updateMatrixWorld(true);
const box=n=>new T.Box3().setFromObject(n,true);
const approx=(a,b)=>assert(Math.abs(a-b)<.00005,`${a} vs ${b}`);
const find=(floor,name)=>{const n=g["furn_"+floor+"f"].getObjectByName(name);assert(n,name);return n;};
const beds=[[2,"chii",.707],[2,"gemini",.610],[3,"gpt",.610],[3,"grok",.610]];
for(const [floor,member,max] of beds){
 const bed=find(floor,"collection_bed_"+member),b=box(bed);
 approx(b.min.y,g["furn_"+floor+"f"].position.y);
 approx(box(bed.getObjectByName("collection_sleep_surface")).max.y,b.min.y+.36);
 assert(b.max.y-b.min.y<max+.016,"low headboards below 0.65 window / 0.67 knee wall");
 assert(b.max.x-b.min.x<1.09 && b.max.z-b.min.z<.69,"beds stay inside unchanged footprint");
}
for(const [floor,name,support] of [
 [1,"collection_table_island",.58],[1,"collection_table_living_coffee",.30],
 [1,"collection_table_sunroom",.436],[1,"collection_table_tea",.28],
 [2,"collection_table_study",.457],[2,"collection_table_terrace",.538],
]){
 const table=find(floor,name);
 const base=g["furn_"+floor+"f"].position.y+(name==="collection_table_study"?.003:0);
 approx(box(table).min.y,base);
 approx(box(table.getObjectByName("collection_tabletop")).max.y,base+support);
}
const entry=box(find(1,"collection_cabinet_entry"));
assert(entry.min.x>=1.25 && entry.max.z<=2.800);
const tea=box(find(1,"collection_cabinet_tea"));
assert(tea.min.x>=3.02&&tea.max.x<=3.50&&tea.min.z>=-4.45&&tea.max.z<=-3.55);
const sofa=find(1,"collection_lounge_shared"), sb=box(sofa);
const sf=LIVING_SALON.sofa.footprint;
assert(sb.min.x>=sf.x0&&sb.max.x<=sf.x1&&sb.min.z>=sf.z0&&sb.max.z<=sf.z1);
assert(Math.abs(sofa.rotation.y-seatRotation(LIVING_SALON.sofa))<1e-9,"salon sofa must face the northeast hearth");
assert(g.furn_1f.getObjectByName("salon_dining_review"),"keep approved dining furniture");
assert(g.furn_2f.getObjectByName("studio_study_design"),"keep approved workstations");
const garden=buildCourtyardDecor(m,true).groups.furn_courtyard;garden.updateMatrixWorld(true);
const gardenTop=garden.getObjectByName("collection_garden_table");assert(gardenTop);
const down=(x,z)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(gardenTop);
assert(!down(3.35,5.55).length&&down(3.38+.02,5.55).length,"umbrella passes through a true aperture");
for(const member of ["chii","gemini","gpt","grok"]){
 const chair=garden.getObjectByName("collection_outdoor_garden_"+member);assert(chair);
 approx(box(chair.getObjectByName("collection_outdoor_seat")).max.y,.35);
}
assert(Object.values(buildCourtyard(m,true)).some(g=>g.getObjectByName("collection_garden_bench")));
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
// The app calls buildVilla without a furniture override.
const all=buildVilla();
const reference=buildVilla({furniturePreview:{fullCollection:true}});
const legacy=buildVilla({furniturePreview:{}});
const stats=all.stats();assert(stats.drawCalls<=150&&stats.triangles<=300000);
assert.deepEqual(stats,reference.stats(),"default scene must match the approved full collection");
assert.notDeepEqual(stats,legacy.stats(),"default scene must not silently fall back to legacy furniture");
for(const key of ["furn_1f","furn_2f","furn_3f"]){
 for(const prop of ["min","max"]){
  const actual=box(all.groups[key])[prop], expected=box(reference.groups[key])[prop];
  assert(actual.distanceTo(expected)<.00001,key+" default furniture bounds");
 }
}
all.dispose();reference.dispose();legacy.dispose();
console.log("Full collection OK: bed and seat levels, kitchen/tea clearances, fixed table anchors, umbrella opening and scene budget.",stats);
