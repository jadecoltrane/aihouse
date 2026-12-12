import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
import {SUNROOM_SEATING} from "../client/src/house/sunroomLayout.ts";

const room=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_1f;
room.updateMatrixWorld(true);
const chair=room.getObjectByName("sunroom_ivory_egg_swing");
const table=room.getObjectByName("sunroom_preserved_afternoon_tea");
const rug=room.getObjectByName("sunroom_linen_rug");
const side=room.getObjectByName("sunroom_swing_side_table");
assert(chair&&table&&side&&rug);
assert(!room.getObjectByName("sunroom_cane_chair")&&!room.getObjectByName("collection_table_sunroom"));
assert.equal(table.getObjectByName("sunroom_high_tea").children.filter(o=>o.name==="sunroom_cake_plate").length,3);
assert(room.getObjectByName("sunroom_planters"));
const {cx,cz,rGlass}=LAYOUT.sunroom,box=o=>new T.Box3().setFromObject(o,true);
const boxes=[chair,table,side].map(box);
assert(Math.abs(boxes[0].min.y-room.position.y-.002)<1e-5,"swing stand is grounded on top of the rug");
for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)
  assert(!boxes[i].intersectsBox(boxes[j]),"separate footprints");
const a=SUNROOM_SEATING.chair.approach;
assert(!boxes.some(b=>b.containsPoint(new T.Vector3(a.x,room.position.y+.17,a.z))));
let total=0,radius=0;
for(const item of [chair,table,side,rug]){
  item.traverse(o=>{
    assert(!o.isLight);
    if(!o.isMesh)return;
    const pos=o.geometry.attributes.position;
    total+=(o.geometry.index?.count??pos.count)/3;
    for(let i=0;i<pos.count;i++){
      const {x,z}=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      radius=Math.max(radius,Math.hypot(x-cx,z-cz));
      assert(x<-1.21&&z>.56,"east entry and north divider remain clear");
    }
  });
}
assert(radius<rGlass-.05,"keep distance from curved glass");
assert(total+192<=7800,"stay within a lean three-object room budget");
console.log("Open egg swing, side table, tea and rug have clear entry/footprints; triangle count",total+192);
