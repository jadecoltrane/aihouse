import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
const m=createMaterials(2),shell=buildShell(m),court=buildCourtyard(m);
const base=court.plinth_base,wall=shell.wall_1f_sunroom;
base.updateMatrixWorld(true);wall.updateMatrixWorld(true);
const garden=base.getObjectByName("sunroom_ledge_flowers");
assert(garden,"planting attached to original plinth");
const soil=garden.getObjectByName("sunroom_ledge_soil");
const bb=new T.Box3().setFromObject(garden);
assert(bb.min.x> -3.85,"all planting stays clear of west staircase cheek at -4.12");
assert(bb.max.z<3.15,"planting stays clear of entry landing");
assert(Math.abs(new T.Box3().setFromObject(soil).max.y-.365)<1e-5);
const {cx,cz}=LAYOUT.sunroom;
const hit=(r,a,objects)=>new T.Raycaster(new T.Vector3(cx+r*Math.cos(a),2,cz+r*Math.sin(a)),new T.Vector3(0,-1,0)).intersectObjects(objects,true);
for(const a of [1.9,2.15,2.4,2.65,2.8]){
 assert(hit(2.52,a,[soil]).length,"soil follows continuous ledge");
 assert.equal(hit(2.82,a,[base,wall]).length,0,"no additional outer stone layer");
}
console.log("Continuous sunroom planting on existing ledge, no outer step, west stairs clear.");
