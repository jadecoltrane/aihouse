import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {readFileSync} from "node:fs";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {SEATED_PULL} from "../client/src/house/firstFloorLayout.ts";
import {seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
const stage=JSON.parse(readFileSync(new URL("../assets/dining-cast/v1/stage.json",import.meta.url)));
const floor=buildFurniture(createMaterials(2,true),{fullCollection:true}).groups.furn_1f;
floor.updateMatrixWorld(true);
const dining=floor.getObjectByName("salon_dining_review");
const find=(n)=>{const o=dining.getObjectByName(n);assert(o,n);return o;};
const p=o=>o.getWorldPosition(new T.Vector3());
const box=o=>new T.Box3().setFromObject(o,true);
const near=(a,b,t=1e-6)=>Math.abs(a-b)<t;
const [cx,cy,cz]=stage.topCenterWorldXYZ;
const top=find("salon_tabletop"), topBox=box(top), center=topBox.getCenter(new T.Vector3());
assert(near(center.x,cx)&&near(center.z,cz)&&near(topBox.max.y,cy));
assert(Math.abs(topBox.max.x-topBox.min.x-stage.tableDiameterH)<.006);
assert.equal(top.userData.topFinish,"french-ivory");
assert.equal(stage.pullH,SEATED_PULL);
const palettes=new Set(), crests=new Set();
for(const [id,member] of Object.entries(stage.members)){
 const chair=find(member.chairName), mesh=find("salon_plate_"+id), arrangement=find("salon_setting_"+id);
 palettes.add(chair.getObjectByName("usable_seat").material.color.getHex());
 crests.add(chair.children.length);
 assert(near(box(chair.getObjectByName("usable_seat")).max.y,.45+stage.seatSurfaceLocalY));
 assert(p(chair).distanceTo(new T.Vector3(...member.seatedXYZ))<1e-6);
 const slot=seatsOf("dining_table").find(s=>Math.hypot(s.x-member.seatedXYZ[0],s.z-member.seatedXYZ[2])<.001);
 assert(slot && near(slot.y,member.seatedXYZ[1]) && Math.cos(seatRotation(slot)-member.yawRadians)>.99999);
 assert(Math.cos(chair.rotation.y-member.yawRadians)>.99999);
 assert(box(mesh).min.y>=cy-1e-6&&box(arrangement).min.y>=cy-1e-6);
}
assert.equal(palettes.size,4,"each resident has their original upholstery");
assert(crests.size>=3,"keep the distinct original chair-back profiles");
for(const n of ["salon_lace_doily","salon_low_rose_bowl","salon_three_candle_fixture"]){
 const b=box(find(n));
 assert(b.min.x>cx-.14&&b.max.x<cx+.14&&b.min.z>cz-.14&&b.max.z<cz+.14);
 assert(b.min.y>=cy-1e-6&&b.max.y<cy+.12,"low, supported "+n);
}
dining.traverse(o=>assert(!o.isLight,"warm candles do not add a realtime source"));
console.log("French round table: unchanged supports and four synchronized seat bearings; low ceremonial decor, no new lights.");
