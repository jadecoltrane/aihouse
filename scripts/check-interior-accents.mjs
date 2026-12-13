import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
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
const supports=(b,p)=>p.min.x>=b.min.x-1e-6&&p.max.x<=b.max.x+1e-6&&p.min.z>=b.min.z-1e-6&&p.max.z<=b.max.z;
// The foyer key dish was retired when the entry was converted to the dressing salon.
for(const [floor,name,cabinet] of [[2,"interior_landing_letters","landing"]]){
 const bounds=box(find(floor,name)),top=furniture["furn_"+floor+"f"].getObjectByName("collection_cabinet_"+cabinet).getObjectByName("collection_cabinet_top");
 const t=box(top);
 assert(supports(t,bounds) && Math.abs(bounds.min.y-t.max.y)<1e-5,name+" stays on its actual supporting cabinet");
}
assert(!furniture.furn_3f.getObjectByName("interior_attic_reading_props"),"deleted reading corner has no floating shelf props");
const scene=buildVilla();
assert(scene.stats().drawCalls<=150,"default scene draw budget not exceeded");
scene.dispose();
console.log("Interior accents OK: supported landing and attic props, static drawing budget.");
