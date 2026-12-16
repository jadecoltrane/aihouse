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
assert(bb.min.x> -3.76,"planting stays inside the original west plinth edge");
assert(bb.max.z<3.15,"planting stays clear of entry landing");
assert(Math.abs(new T.Box3().setFromObject(soil).max.y-.350)<1e-5);
const edge=garden.getObjectByName("sunroom_ledge_edging");assert(edge&&edge.material===m.exteriorStoneTread);
assert(base.getObjectByName("villa_plinth_top").material===m.exteriorStoneTread);
assert(m.exteriorStoneBase.color.equals(m.exteriorStoneTread.color),"stone roles share the daylight albedo");
const {cx,cz}=LAYOUT.sunroom;
const hit=(r,a,objects)=>new T.Raycaster(new T.Vector3(cx+r*Math.cos(a),2,cz+r*Math.sin(a)),new T.Vector3(0,-1,0)).intersectObjects(objects,true);
for(const a of [1.61,1.7,1.9,2.15,2.4,2.65,2.8,3.0,3.10]){
 assert(hit(2.47,a,[soil]).length,"soil follows full arc including both straight returns");
 assert.equal(hit(2.82,a,[base,wall]).length,0,"no additional outer stone layer");
}
court.courtyard.updateMatrixWorld(true);
const stair=court.courtyard.getObjectByName("west_south_joined_stair");
assert(stair);
const sb=new T.Box3().setFromObject(stair,true);
assert(sb.min.x>=-5.05&&sb.max.x>=-3.765&&sb.max.x<=-3.75,"stair fits porch and meets flower-room plinth");
assert(sb.max.z<=1.0,"no protruding south cheek or oversized toe");
for(const x of [-4.98,-4.39,-3.79]){
  for(const z of [.57,.73,.89]){
    const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
    assert(ray.intersectObject(stair,true).length,"solid stair across entire width");
  }
}
console.log("Continuous sunroom flower bed, matched stone top, joined west stair, no extra stone layer.");
