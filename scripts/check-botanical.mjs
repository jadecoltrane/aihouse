import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
const mats=createMaterials(2), outdoor=buildCourtyardDecor(mats,true).groups.furn_courtyard;
const outdoorForms = new Set(), indoorForms = new Set();
const {fence}=LAYOUT;
const box=o=>new T.Box3().setFromObject(o,true);
function review(name,o){
 const b=box(o);
 assert(!b.isEmpty(),name);
 o.traverse(m=>{if(m.isMesh)assert(!m.castShadow && m.geometry.attributes.uv,name);});
 return b;
}
outdoor.updateMatrixWorld(true);
const balls=outdoor.children.filter(o=>o.name==="botanical_clipped_accent");
assert.equal(balls.length,0,"the entry urns use flower clusters and no clipped topiary");
for(const o of outdoor.children){
 if(!o.name.startsWith("botanical_")||o.isMesh)continue;
 const b=review(o.name,o);outdoorForms.add(o.name);
 assert(b.min.x>=fence.x0 && b.max.x<=fence.x1 && b.min.z>=fence.z0 && b.max.z<=fence.z1);
 assert(b.max.x<=-.25 || b.min.x>=1.35 || b.max.z<4.51,"front path stays open");
}
assert(outdoorForms.size>=5);
const planters=Object.values(buildCourtyard(mats,true)).flatMap(g=>g.children)
 .filter(o=>o.name.startsWith("botanical_"));
assert(planters.length>=12,"both walls use mixed foliage");
for(const p of planters)review(p.name,p);
for(const g of Object.values(buildFurniture(mats,{fullCollection:true}).groups)){
 g.updateMatrixWorld(true);
 g.traverse(o=>{if(o.name.startsWith("botanical_")){indoorForms.add(o.name); review(o.name,o);}});
}
assert(indoorForms.size>=4,"room planters use distinct leaf silhouettes");
console.log("Botanical OK: mixed wall beds, five garden forms, four indoor forms, no clipped topiary and no path intrusion.");
