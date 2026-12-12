import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {SEAT_HEIGHTS} from "../client/src/house/furnitureConfig.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";

const room=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_1f;
room.updateMatrixWorld(true);
const chairs=room.children.filter(o=>o.name==="sunroom_cane_chair");
const table=room.getObjectByName("collection_table_sunroom");
const rug=room.getObjectByName("sunroom_linen_rug");
const bounds=o=>new T.Box3().setFromObject(o,true);
assert.equal(chairs.length,2);
assert.equal(table.getObjectByName("sunroom_high_tea").children.filter(o=>o.name==="sunroom_cake_plate").length,3);
const {cx,cz,rGlass}=LAYOUT.sunroom;
let total=0,maxRadius=0;
for(const item of [...chairs,table,rug]){
  item.traverse(o=>{
    assert(!o.isLight);
    if (!o.isMesh) return;
    const pos=o.geometry.attributes.position;
    total+=(o.geometry.index?.count??pos.count)/3;
    for(let i=0;i<pos.count;i++){
      const {x,z}=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      maxRadius=Math.max(maxRadius,Math.hypot(x-cx,z-cz));
      assert(x<(item===rug?-1.2:-1.5)&&z>.56,"east entry and north divider remain clear");
    }
  });
}
assert(maxRadius<rGlass-.05,"keep distance from the curved glass");
assert(total+2*48*2<=5024,"old chair/table pair 4424 + max 600, including both rug borders");
for(const chair of chairs){
  const pad=bounds(chair.getObjectByName("sunroom_cherry_cushion"));
  assert(Math.abs(pad.max.y-room.position.y-SEAT_HEIGHTS.sofa)<.00001);
  assert(Math.abs(bounds(chair).min.y-bounds(rug).max.y)<.00001);
  assert(bounds(chair).distanceToPoint(table.getWorldPosition(new T.Vector3()))>.34);
  const forward=chair.getWorldDirection(new T.Vector3());
  assert(forward.dot(table.position.clone().sub(chair.position).normalize())>.999);
}
console.log("Two grounded seats face opal tea table; entrance clear. Outer radius",maxRadius);
