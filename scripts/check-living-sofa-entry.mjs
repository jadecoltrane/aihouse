import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LIVING_JOURNAL_POINT,LIVING_SALON,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";

const geometry=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_1f;
geometry.updateMatrixWorld(true);
function find(name){
 const o=geometry.getObjectByName(name);assert(o,name);return o;
}
const sofa=find("collection_lounge_shared"), coff=find("collection_table_living_coffee");
const salon=find("living_coffee_arrangement");
const toBox=o=>new T.Box3().setFromObject(o,true);
const seatFacing=new T.Vector3(0,0,1).transformDirection(sofa.matrixWorld);
const entryEye=new T.Vector3(.55,FLOOR_Y.f1+.95,2.79);
const sofaCenter=sofa.getWorldPosition(new T.Vector3());
const doorVector=entryEye.clone().sub(sofaCenter);doorVector.y=0;doorVector.normalize();
assert(seatFacing.dot(doorVector)>.25,"from front door, the arrival view must be on the sofa seat side, not behind it");
assert(seatFacing.dot(coff.getWorldPosition(new T.Vector3()).sub(sofaCenter).normalize())>.90,"sofa engages the coffee table");
const sofaBox=toBox(sofa),coffeeBox=toBox(coff);
const top=toBox(coff.getObjectByName("collection_tabletop"));
assert(coffeeBox.max.x+.45<sofaBox.min.x,"leave actual sofa-to-table clearance");
const hall=new T.Box3(new T.Vector3(.025,FLOOR_Y.f1+.05,1.10),new T.Vector3(1.075,FLOOR_Y.f1+1.9,2.90));
assert(!hall.intersectsBox(sofaBox)&&!hall.intersectsBox(coffeeBox),"front-door passage stays unobstructed");
assert(!sofaBox.intersectsBox(toBox(find("salon_chair_chii")))&&!sofaBox.intersectsBox(toBox(find("salon_chair_gpt"))),"unchanged dining chairs stay clear");
for(const slot of seatsOf("living_sofa")){
 assert.equal(sofa.rotation.y,seatRotation(slot));
 assert(!coffeeBox.containsPoint(new T.Vector3(slot.x,slot.y+.15,slot.z)));
 assert(slot.x<sofaBox.min.x&&slot.z>sofaBox.min.z&&slot.z<sofaBox.max.z);
}
const ray=new T.Raycaster(entryEye,sofa.localToWorld(new T.Vector3(-.18,.342,.128)).sub(entryEye).normalize());
const hits=ray.intersectObject(sofa,true);
assert(hits.length>0&&hits[0].point.x<sofaCenter.x+.01,"doorway ray first meets the near arm/seat side");
for(const name of ["interior_ceramic_lamp","interior_open_book"]){
 const obj=toBox(salon.getObjectByName(name));
 assert(Math.abs(obj.min.y-top.max.y)<.002&&obj.min.x>=top.min.x&&obj.max.x<=top.max.x&&obj.min.z>=top.min.z&&obj.max.z<=top.max.z,"props move with their real table");
}
const journalCenter=salon.getObjectByName("interior_open_book").getWorldPosition(new T.Vector3());
assert(Math.abs(journalCenter.x-LIVING_JOURNAL_POINT.x)<1e-6&&Math.abs(journalCenter.z-LIVING_JOURNAL_POINT.z)<1e-6,
  "journal hotspot follows the rotated tabletop prop");
assert(LIVING_JOURNAL_POINT.y>journalCenter.y&&LIVING_JOURNAL_POINT.y<journalCenter.y+.04);
assert(coff.position.x===0&&salon.position.x===LIVING_SALON.coffee.x);
console.log("Salon OK: entry sees the seat side, clear hall and dining seats, sofa and props aligned.");
