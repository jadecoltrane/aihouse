import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";

const mats=createMaterials(2);
const g=buildShell(mats).wall_1f_sunroom;
g.updateMatrixWorld(true);
assert(!g.getObjectByName("sunroom_end_post_sheers"));
const mullions=[];g.traverse(o=>{if(o.name==="sunroom_slim_mullion")mullions.push(o);});
assert.equal(mullions.length,5);
const cornice=g.getObjectByName("sunroom_ivory_relief_cornice");
const arch=[];g.traverse(o=>{if(o.name==="sunroom_french_arch")arch.push(o);});
const glass=g.getObjectByName("sunroom_clear_arc");
assert.equal(arch.length,4);
assert(cornice&&glass.material.transparent);
const box=o=>new T.Box3().setFromObject(o,true);
assert(box(cornice).max.y>=FLOOR_Y.f2-.12&&box(cornice).max.y<FLOOR_Y.f2-.07,
  "cornice meets underside instead of puncturing terrace");
for(const o of [...arch,glass,...mullions]){
  assert(box(o).max.y<FLOOR_Y.f2-.10,"all frames and glass stop below terrace flooring");
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
v.setView("show");v.advanceView(performance.now()+1500);assert(v.groups.courtyard.visible);
v.setView("f2");v.advanceView(performance.now()+1500);assert(!v.groups.courtyard.visible,"new frame follows existing cutaway");
v.dispose();
// Sunroom frame is one material with the other columns (Jade 2026-12-20):
// mullions, capitals, foot, cornice, arches and keystones all windowTrim.
g.traverse(o=>{if(o.isMesh&&o.name.startsWith("sunroom_")&&o.name!=="sunroom_clear_arc")
  assert.equal(o.material,mats.windowTrim,o.name+" must share the column material");});
console.log("Four French arches and continuous cornice finish against the deck; cutaway preserved.");
