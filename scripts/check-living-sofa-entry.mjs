import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LIVING_JOURNAL_POINT,LIVING_SALON,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {FIRST_FLOOR_PLAN,ROUND_DINING,SALON_ACCENTS,SEATED_PULL} from "../client/src/house/firstFloorLayout.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {buildElevator} from "../client/src/house/elevator.ts";
import {FLOOR_Y,LAYOUT} from "../client/src/house/villaConfig.ts";
const m=createMaterials(2), floor=buildFurniture(m,{fullCollection:true}).groups.furn_1f;
floor.updateMatrixWorld(true);
const find=name=>{const o=floor.getObjectByName(name);assert(o,name);return o;};
const box=o=>new T.Box3().setFromObject(o,true);
const p=o=>o.getWorldPosition(new T.Vector3());
const near=(a,b)=>Math.abs(a-b)<.00002;
const y0=FLOOR_Y.f1;
const sofa=find("collection_lounge_shared"), coffee=find("collection_table_living_coffee"), hearth=find("living_french_hearth");
const normal=new T.Vector3(0,0,1).transformDirection(sofa.matrixWorld);
const sofaCenter=p(sofa), hearthCenter=p(hearth);
assert(near(sofaCenter.x,hearthCenter.x)&&normal.dot(hearthCenter.sub(sofaCenter).normalize())>.999,
 "sofa faces the hearth directly");
const sofaBox=box(sofa),coffeeBox=box(coffee),hearthBox=box(hearth);
assert(sofaBox.min.z-coffeeBox.max.z>=.366,"retain usable leg space in front of the sofa");
assert(sofaBox.min.z-hearthBox.max.z<2.13 && coffeeBox.min.z-hearthBox.max.z>1.15,"pull in the lounge while leaving room before the hearth");
assert(coffeeBox.min.x>2.4&&hearthBox.min.x>2.54&&sofaBox.max.x<3.525);
const rug=box(find("interior_rug_living"));assert(rug.min.x>2.);
const entry=box(find("collection_cabinet_entry"));
assert(entry.min.x>1.20&&entry.max.z<2.8,"entry cabinet east of arch and anchored along south wall");
assert(near(entry.max.x-entry.min.x,.87)&&near(entry.min.y,y0),"old .87H cabinet, not resized");
const accents=[
  ["cabinet","salon_french_glazed_display"],["chair","salon_rose_armchair"],
  ["lamp","salon_warm_shaded_floor_lamp"],["plant","salon_tall_lush_plant"],["posy","salon_display_posy"]
].map(([id,name])=>{
  const object=find(name), bounds=box(object), fp=SALON_ACCENTS[id].footprint;
  assert(bounds.min.x>=fp.x0&&bounds.max.x<=fp.x1&&bounds.min.z>=fp.z0&&bounds.max.z<=fp.z1,
    name+" actual mesh fits its navigation footprint");
  assert(Math.abs(bounds.min.y-y0)<.004,name+" rests on the floor");
  return bounds;
});
const [cabinet,chair,lamp,plant,posy]=accents;
assert(cabinet.min.z>1.95&&cabinet.max.x<3.525&&cabinet.max.z<2.825,
  "display stays in the southeast bay and does not cover the side window");
assert(plant.min.z-hearthBox.max.z>.06&&plant.max.z< -1.95&&plant.max.x<3.525&&plant.max.y-y0>1.25,
  "greenery beside hearth leaves fireplace and east glazing separate");
assert(sofaBox.min.x-chair.max.x>.12 && chair.max.z<.05 && lamp.min.x>chair.max.x && lamp.max.x<sofaBox.min.x && lamp.min.z<chair.max.z,
  "lamp sits in the narrow corner between the sofa and armchair");
const armchair=find("salon_rose_armchair"),seatLine=armchair.localToWorld(new T.Vector3(0,.29,0));
const teaTarget=new T.Vector3(coffeeBox.getCenter(new T.Vector3()).x,seatLine.y,coffeeBox.getCenter(new T.Vector3()).z);
const teaDelta=teaTarget.clone().sub(seatLine);
assert(new T.Vector3(0,0,1).transformDirection(armchair.matrixWorld).dot(teaDelta.clone().normalize())>.995,
  "chair neatly points toward the coffee table");
const conversation=new T.Ray(seatLine,teaDelta.normalize());
assert(!conversation.intersectBox(sofaBox,new T.Vector3()),"conversation to coffee passes in front of sofa arm");

assert(!posy.intersectsBox(entry)&&!cabinet.intersectsBox(entry),"original entry cabinet kept uncluttered");
const warmShade=find("salon_warm_lamp_shade");
let addedLight=false;find("salon_warm_shaded_floor_lamp").traverse(o=>{addedLight||=!!o.isLight;});
assert(!addedLight&&warmShade.material.emissiveIntensity>.1&&warmShade.material.emissiveIntensity<.23&&!warmShade.castShadow,
  "fabric shade softly glows without a light source, shadows, or brighter room");
const architecturalSouth=buildShell(m).wall_1f_s;architecturalSouth.updateMatrixWorld(true);
const glass=find("salon_display_glass");
assert(glass.material.transparent&&glass.material.side===T.FrontSide&&!glass.material.depthWrite&&!glass.castShadow);
const eye=new T.Vector3(2.27,1.31,3.89),target=glass.localToWorld(new T.Vector3(.085,.115,0));
const rayDirection=target.clone().sub(eye);
const view=new T.Raycaster(eye,rayDirection.clone().normalize(),.01,rayDirection.length()+.006);
const entryGlazing=view.intersectObject(architecturalSouth,true);
assert(entryGlazing.length>0&&entryGlazing.every(i=>i.object.material.transparent),"viewer looks through the actual front window, never through its frame/wall");
assert(view.intersectObject(find("salon_french_glazed_display"),true)[0]?.object===glass,"actual display pane visible through the front window");
const top=box(find("salon_tabletop"));
assert(Math.abs((top.max.x-top.min.x)-ROUND_DINING.diameter)<.035);
assert(Math.abs((top.max.z-top.min.z)-ROUND_DINING.diameter)<.035);
assert(near(top.max.y,y0+.50));
assert(top.max.x<.075,"round top stays on the kitchen side of the center");
const consoleDivider=box(find("french_dining_entry_console"));
assert(near(consoleDivider.min.y,y0)&&consoleDivider.max.x<-.51&&consoleDivider.max.z<.91);
const collisionParts=[sofaBox,coffeeBox,hearthBox,entry,top,consoleDivider,...accents];
const island=box(find("collection_table_island"));
const lift=buildElevator(m).elevator_f1;lift.updateMatrixWorld(true);
const liftBounds=box(lift);
assert(near(p(lift.getObjectByName("paris_lift_south_entry")).x,(LAYOUT.elevator.x0+LAYOUT.elevator.x1)/2));
const interior=buildShell(m).part_1f_int;interior.updateMatrixWorld(true);
const oldBacking=box(interior);
assert(oldBacking.max.z<-1.7,"marked central wall and original chimney-breast are gone");
for(const [i,seat] of ROUND_DINING.seats.entries()){
 const configured=seatsOf("dining_table")[i];
 const chair=find("salon_chair_"+seat.member);
 const origin=p(chair);
 assert(near(origin.x,configured.x)&&near(origin.z,configured.z)&&near(chair.rotation.y,seatRotation(configured)));
 assert(near(box(chair.getObjectByName("usable_seat")).max.y,y0+configured.seatHeight));
 const axis=new T.Vector3(0,0,1).transformDirection(chair.matrixWorld);
 const tableCenter=new T.Vector3(FIRST_FLOOR_PLAN.dining.x,y0,FIRST_FLOOR_PLAN.dining.z);
 assert(axis.dot(tableCenter.sub(origin).normalize())>.9999,"chair faces radial table center");
 // Measure the same full pull from parked, not another .12 beyond seated.
 const placed=box(chair).translate(axis.clone().multiplyScalar(SEATED_PULL));
 const pulled=placed.clone().translate(axis.multiplyScalar(-.12));
 const sweep=placed.clone().union(pulled);
 assert(!sweep.intersectsBox(island)&&!sweep.intersectsBox(liftBounds)&&!sweep.intersectsBox(oldBacking),seat.id);
 const dish=box(find("salon_plate_"+seat.member));
 assert(dish.min.x>top.min.x&&dish.max.x<top.max.x&&dish.min.z>top.min.z&&dish.max.z<top.max.z);
 collisionParts.push(sweep);
}
collisionParts.push(island,oldBacking,liftBounds);
function route(points,w,label){
 for(let j=1;j<points.length;j++)for(let i=0;i<=30;i++){
  const t=i/30,x=points[j-1][0]*(1-t)+points[j][0]*t,z=points[j-1][1]*(1-t)+points[j][1]*t;
  const b=new T.Box3(new T.Vector3(x-w/2,y0+.04,z-w/2),new T.Vector3(x+w/2,y0+1.,z+w/2));
  assert(!collisionParts.some(o=>o.intersectsBox(b)),label+" "+[x,z]);
 }
}
route([[.55,2.76],[.55,1.58],[.88,1.11],[.88,-.92]],.72,"main entry to working lift's landing");
route([[.55,1.24],[-.44,1.24],[-1.22,1.24]],.66,"left branch toward greenhouse and dining");
route([[.55,1.24],[-.18,1.24],[-.18,.89]],.66,"approach to southern round table edge");
route([[.88,-.96],[1.86,-.96],[1.86,-2.55]],.66,"right branch leads to tea-room door, outside lift");
route([[.88,1.37],[2.52,1.37],[2.52,2.1]],.39,"entrance also reaches display-side browsing area");
for(const slot of seatsOf("living_sofa")){
 assert.equal(sofa.rotation.y,seatRotation(slot));
 assert(!coffeeBox.containsPoint(new T.Vector3(slot.x,slot.y+.15,slot.z)));
 assert(slot.z<sofaBox.min.z&&slot.x>sofaBox.min.x&&slot.x<sofaBox.max.x);
}
const tableTop=box(coffee.getObjectByName("collection_tabletop"));
const arrangement=find("living_coffee_arrangement");
for(const name of ["interior_ceramic_lamp","interior_open_book"]){
 const prop=box(arrangement.getObjectByName(name));
 assert(Math.abs(prop.min.y-tableTop.max.y)<.002&&prop.min.x>=tableTop.min.x&&prop.max.x<=tableTop.max.x);
}
const journal=p(arrangement.getObjectByName("interior_open_book"));
assert(near(journal.x,LIVING_JOURNAL_POINT.x)&&near(journal.z,LIVING_JOURNAL_POINT.z));
assert(LIVING_JOURNAL_POINT.y>journal.y&&LIVING_JOURNAL_POINT.y<journal.y+.04);
console.log("Ground layout OK: four original chairs including pull sweep, right salon aligned, entry and two paths clear, working lift unaltered.");
