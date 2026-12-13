import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";

const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_1f;
g.updateMatrixWorld(true);
const find=name=>{const m=g.getObjectByName(name);assert(m,name);return m;};
const box=o=>new T.Box3().setFromObject(o,true);
const relative=y=>y-FLOOR_Y.f1;
const grounded=o=>assert(Math.abs(relative(box(o).min.y))<.015,o.name+" must sit on the floor");
const covers=(b,x,z)=>b.min.x<x&&x<b.max.x&&b.min.z<z&&z<b.max.z;
const bounds=(id,name)=>{
 const r=FURNITURE_CATALOG.find(o=>o.id===id).footprint;
 const b=box(find(name));
 assert(b.min.x>=r.x0-.0001&&b.max.x<=r.x1+.0001&&b.min.z>=r.z0-.015&&b.max.z<=r.z1+.0001,id+" declared footprint");
};
const fixtures=find("ivory_kitchen_cabinetry"),fridge=find("kitchen_vintage_blush_fridge"),island=find("collection_table_island");
for(const o of [fixtures,fridge,island])grounded(o);
bounds("kitchen_counter_n","ivory_kitchen_cabinetry");
bounds("kitchen_counter_n","kitchen_french_enamel_range");
bounds("kitchen_fridge","kitchen_vintage_blush_fridge");
bounds("kitchen_island","collection_table_island");
const hood=find("kitchen_curved_plaster_hood");
assert.equal(hood.parent.userData.hideWithWall,"wall_1f_n_w");
assert.equal(fridge.parent.name,"furn_1f","freestanding fridge stays visible");
assert(box(hood).max.x< -2.72 && box(hood).min.z< -2.82,"wall fitted and clear of kitchen windows");
const lens=find("stove_hood_light");
assert.equal(lens.userData.mountSupport,hood.parent.userData.hideWithWall);
assert(Math.abs(box(lens).max.y-1.795)<.002);
const counterTop=g.children.filter(o=>o.name==="kitchen_honed_worktop");
assert.equal(counterTop.length,3);
const top=island.getObjectByName("collection_tabletop");
for(const w of [...counterTop,top])assert.equal(w.userData.topFinish,"honed-cream");
const islandTop=box(top);
for(const name of ["kitchen_island_tiered_dessert_stand","kitchen_island_pale_fruit_bowl"]){
 const b=box(find(name));assert(Math.abs(b.min.y-islandTop.max.y)<1e-5);
 assert(covers(islandTop,b.min.x,b.min.z)&&covers(islandTop,b.max.x,b.max.z));
}
const basin=box(find("kitchen_sink_well")),faucet=box(find("kitchen_gooseneck"));
assert(basin.max.y<box(find("kitchen_apron_sink")).max.y&&basin.max.y<faucet.min.y);
for(const mesh of [hood,fixtures,fridge,island])mesh.traverse(m=>assert(!m.isLight&&!m.castShadow));
const names=new Map([
 ["kitchen_stove_slot","kitchen_stove_target"],["kitchen_sink_slot","kitchen_sink_target"],
 ["kitchen_fridge_slot","kitchen_fridge_target"],["kitchen_island_slot","kitchen_island_target"],
]);
const blocking=FURNITURE_CATALOG.filter(item=>item.floor===1&&item.blocking);
const roomy=(x,z,r=.1)=>blocking.every(({footprint:f})=>!(x+r>f.x0&&x-r<f.x1&&z+r>f.z0&&z-r<f.z1));
for(const item of blocking)for(const slot of item.slots){
 if(!names.has(slot.id))continue;
 const target=find(names.get(slot.id)).getWorldPosition(new T.Vector3());
 assert(target.distanceTo(new T.Vector3(slot.interactTarget.x,slot.interactTarget.y,slot.interactTarget.z))<1e-8);
 assert(roomy(slot.x,slot.z),slot.id+" approach is clear");
}
// From the west door to the stove + sink aisle, beside (not through) the island.
for(let i=0;i<=20;i++){
 const x=-2.62,z=-.96-i*.05;
 assert(roomy(x,z), "west door to stove aisle");
}
console.log("Ivory kitchen: preserved window and side-door clearance, floor contacts, island details, reachable anchors and no extra lights.");
