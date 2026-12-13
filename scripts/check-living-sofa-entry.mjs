import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LIVING_JOURNAL_POINT,LIVING_SALON,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {DRESSING_SALON,FIRST_FLOOR_PLAN,ROUND_DINING,LIVING_SECTIONAL,SEATED_PULL} from "../client/src/house/firstFloorLayout.ts";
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
const coffee=find("collection_table_living_coffee"),hearth=find("living_french_hearth");
const coffeeBox=box(coffee),hearthBox=box(hearth);
const footprint=(name,fp,eps=0)=>{
 const b=box(find(name));
 assert(b.min.x>=fp.x0-eps&&b.max.x<=fp.x1+eps&&b.min.z>=fp.z0-eps&&b.max.z<=fp.z1+eps,name+" footprint "+b.min.toArray()+" "+b.max.toArray());
 assert(Math.abs(b.min.y-y0)<.005,name+" rests on the floor");
 return b;
};
const frame=find("living_one_piece_l_frame"), rail=box(frame);
assert(frame.isMesh&&near(rail.min.y,y0+.105)&&rail.max.y<y0+.223);
const floorRay=(x,z,o)=>new T.Raycaster(new T.Vector3(x,y0+1,z),new T.Vector3(0,-1,0)).intersectObject(o);
for(const [x,z] of [[2.35,-.1],[3.26,-.1],[3.2,-1.4],[3.2,-.38]])assert(floorRay(x,z,frame).length,"this exact frame supports both wings without a gap");
assert(!floorRay(2.43,-.82,frame).length,"frame does not bridge over the L's empty interior");
assert(box(find("living_rolled_arm")).max.y<y0+.42&&box(find("living_knit_throw")).min.y<rail.min.y);
const long=footprint("living_sectional_long",LIVING_SECTIONAL.front);
const short=footprint("living_sectional_return",LIVING_SECTIONAL.return);
const lamp=footprint("salon_warm_shaded_floor_lamp",LIVING_SECTIONAL.lamp.footprint);
assert(long.min.z-coffeeBox.max.z>=.365);
assert(short.min.z-hearthBox.max.z>.70 && short.max.x<3.525);
assert(lamp.min.z>long.max.z&&lamp.min.x>3.25);
const mantel=box(hearth.getObjectByName("living_hearth_rose_posy"));
assert(mantel.min.y>y0+.84&&mantel.max.y<y0+1.05);
for(const name of ["collection_cabinet_entry","salon_french_glazed_display","salon_display_posy","salon_rose_armchair",
 "salon_tall_lush_plant","collection_lounge_shared","interior_rug_living"])
 assert(!floor.getObjectByName(name),name+" removed");
const dressing=[
  ["chaise","dressing_tufted_chaise"],["mirror","dressing_arched_mirror"],
  ["rack","dressing_hat_rack"],["lamp","dressing_warm_floor_lamp"]
].map(([id,name])=>{
  const o=find(name),b=box(o),fp=DRESSING_SALON[id].footprint;
  assert(b.min.x>=fp.x0&&b.max.x<=fp.x1&&b.min.z>=fp.z0&&b.max.z<=fp.z1,name+" footprint "+b.min.toArray()+" "+b.max.toArray());
  assert(b.min.y-y0<.02&&b.max.z<2.825&&b.max.x<3.525,name+" is grounded and clear of exterior wall structures");
  let lights=0;o.traverse(obj=>{lights+=Number(!!obj.isLight);});assert(!lights);
  return b;
});
for(let i=0;i<dressing.length;i++)for(let j=i+1;j<dressing.length;j++)assert(!dressing[i].intersectsBox(dressing[j]),"dressing objects remain separate");
const pedestal=find("salon_floor_lamp_pedestal");
const pedestalBox=box(pedestal);
assert(near(pedestalBox.min.y,y0)&&near(pedestalBox.max.y,y0+.926));
for(const h of [.009,.091,.39,.62,.856,.91]){
 const origin=new T.Vector3(LIVING_SECTIONAL.lamp.x-.13,y0+h,LIVING_SECTIONAL.lamp.z);
 assert(new T.Raycaster(origin,new T.Vector3(1,0,0)).intersectObject(pedestal).length,"pedestal joins floor, rod and shade continuously");
}
assert(!floor.getObjectByName("living_round_bolster")&&!floor.getObjectByName("living_knit_stitches"));
const warmShade=find("salon_warm_lamp_shade");
let addedLight=false;find("salon_warm_shaded_floor_lamp").traverse(o=>{addedLight||=!!o.isLight;});
assert(!addedLight&&warmShade.material.emissiveIntensity>.1&&warmShade.material.emissiveIntensity<.23&&!warmShade.castShadow,
  "fabric shade softly glows without a light source, shadows, or brighter room");
const architecturalSouth=buildShell(m).wall_1f_s;architecturalSouth.updateMatrixWorld(true);
const grid=architecturalSouth.getObjectByName("dressing_garden_window_grid");
assert(grid?.children.length>=12,"arched opening has coordinated lattice and pink tieback curtains");
assert(!buildShell(m).wall_1f_e.getObjectByName(grid.name),"pool-side window is not decorated twice");
const eye=new T.Vector3(2.50,1.33,3.89),target=new T.Vector3(2.50,1.33,2.35);
const rayDirection=target.clone().sub(eye);
const view=new T.Raycaster(eye,rayDirection.clone().normalize(),.01,rayDirection.length()+.006);
const entryGlazing=view.intersectObject(architecturalSouth,true);
assert(entryGlazing.length>0&&entryGlazing.every(i=>i.object.material.transparent),"viewer sees through garden glazing between thin bars");
const top=box(find("salon_tabletop"));
assert(Math.abs((top.max.x-top.min.x)-ROUND_DINING.diameter)<.035);
assert(Math.abs((top.max.z-top.min.z)-ROUND_DINING.diameter)<.035);
assert(near(top.max.y,y0+.50));
assert(top.max.x<.075,"round top stays on the kitchen side of the center");
assert(!floor.getObjectByName("french_dining_entry_console"),"leave the back of the dining chairs open");
const collisionParts=[long,short,lamp,coffeeBox,hearthBox,top,...dressing];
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
collisionParts.push(island,oldBacking,liftBounds,box(find("kitchen_porcelain_dresser")),
  box(find("kitchen_vintage_blush_fridge")),box(find("ivory_kitchen_cabinetry")));
function route(points,w,label){
 for(let j=1;j<points.length;j++)for(let i=0;i<=30;i++){
  const t=i/30,x=points[j-1][0]*(1-t)+points[j][0]*t,z=points[j-1][1]*(1-t)+points[j][1]*t;
  const b=new T.Box3(new T.Vector3(x-w/2,y0+.04,z-w/2),new T.Vector3(x+w/2,y0+1.,z+w/2));
  assert(!collisionParts.some(o=>o.intersectsBox(b)),label+" "+[x,z]);
 }
}
// Check a continuous body-width sweep with all four chair pull zones occupied.
route([[-3.48,-.48],[-1.37,-.48],[-1.37,-1.70],[-2.59,-1.70],[-2.59,-.48]],.49,"kitchen loop");
route([[-1.37,-.48],[-1.37,.85]],.49,"kitchen to foyer");
route([[.55,2.76],[.55,1.58],[.88,1.11],[.88,-.92]],.72,"main entry to working lift's landing");
route([[.55,1.24],[-.44,1.24],[-1.22,1.24]],.66,"left branch toward greenhouse and dining");
route([[.55,1.24],[-.18,1.24],[-.18,.89]],.66,"approach to southern round table edge");
route([[.88,-.96],[1.75,-.96],[1.75,-2.55]],.66,"right branch leads to tea-room door, outside lift");
route([[.88,1.34],[2.47,1.34]],.39,"entrance also reaches the front of the dressing chaise");
const livingSeats=seatsOf("living_sofa");
assert.equal(livingSeats.length,4);
for(const slot of livingSeats){
 const seat=find(slot.id), target=slot.seatTarget;
 assert(target);
 assert(near(p(seat).x,target.x)&&near(p(seat).z,target.z));
 const hits=new T.Raycaster(new T.Vector3(target.x,y0+1,target.z),new T.Vector3(0,-1,0)).intersectObject(seat);
 assert(hits.length&&near(hits[0].point.y,target.y),slot.id+" hits the top face of its own cushion");
 const approach=new T.Vector3(slot.x,y0+.15,slot.z);
 assert(!collisionParts.some(o=>o.containsPoint(approach)),slot.id+" standing point is in free floor space");
 assert(Math.abs(target.y-y0-slot.seatHeight)<.000001);
 assert.equal(slot.facingDeg,slot.id.endsWith("chaise")?270:0);
}
assert(livingSeats.slice(1,3).every((s,i)=>s.seatTarget.x-livingSeats[i].seatTarget.x>.43));
const lying=seatsOf("living_sectional_return")[0];
assert.equal(lying.action,"Sleep");
assert.equal(lying.facingDeg,0);
const chaise=find("living_sofa_chaise");
assert(near(floorRay(lying.lieTarget.x,lying.lieTarget.z,chaise)[0].point.y,lying.lieTarget.y));
assert(Math.abs(box(chaise).max.z-box(chaise).min.z-1.214)<.001&&near(box(chaise).max.y,y0+LIVING_SECTIONAL.chaise.top)&&short.max.y<y0+.36,"an open low chaise actually supports lying down");
const tableTop=box(coffee.getObjectByName("collection_tabletop"));
const arrangement=find("living_coffee_arrangement");
for(const name of ["living_afternoon_tea_tray","interior_open_book"]){
 const prop=box(arrangement.getObjectByName(name));
 assert(Math.abs(prop.min.y-tableTop.max.y)<.002&&prop.min.x>=tableTop.min.x&&prop.max.x<=tableTop.max.x);
}
const journal=p(arrangement.getObjectByName("interior_open_book"));
assert(near(journal.x,LIVING_JOURNAL_POINT.x)&&near(journal.z,LIVING_JOURNAL_POINT.z));
assert(LIVING_JOURNAL_POINT.y>journal.y&&LIVING_JOURNAL_POINT.y<journal.y+.04);
console.log("Ground layout OK: four dining chair pull sweeps and four exact physical sofa anchors; lift, foyer and dining routes clear.");
