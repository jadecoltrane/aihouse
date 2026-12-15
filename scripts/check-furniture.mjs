#!/usr/bin/env bun
import { DINING_SEAT_HEIGHT } from "../client/src/house/firstFloorLayout.ts";
import "./canvas-stub.mjs";
import {createMaterials} from "../client/src/house/materials.ts";
// 阶段三离线检查。只创建家具几何，不连数据库、不依赖浏览器或宿主 SDK。
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { buildCourtyardDecor } from "../client/src/house/courtyardDecor.ts";
import { DINING_LOW_CHAIR_PROTOTYPE, FURNITURE_CATALOG, SEAT_HEIGHTS, seatsOf, STOVE_X } from "../client/src/house/furnitureConfig.ts";
import { FLOOR_Y, LAYOUT } from "../client/src/house/villaConfig.ts";

const levels = [0.05, FLOOR_Y.f1, FLOOR_Y.f2, FLOOR_Y.f3];
const ids = new Set();
const slots = [];
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const contains = (b, s) => b.radius!==undefined
  ? Math.hypot(s.x-(b.x0+b.x1)/2,s.z-(b.z0+b.z1)/2)<=b.radius
  : b.x0 <= s.x && s.x <= b.x1 && b.z0 <= s.z && s.z <= b.z1;
const blockers = FURNITURE_CATALOG.filter(item => item.blocking);
for (const item of FURNITURE_CATALOG) {
  const { footprint: b, floor, id } = item;
  assert(!ids.has(id) && b.x0 < b.x1 && b.z0 < b.z1, id);
  ids.add(id);
  const others = blockers.filter(other => other.floor === floor);
  if (item.blocking) {
    for (const other of others) {
      assert(other === item || !overlap(b, other.footprint), id + " / " + other.id);
    }
    if (floor > 0) assert(!overlap(b, LAYOUT.elevator), id + " × elevator");
  }
  for (const slot of item.slots) {
    assert(!ids.has(slot.id), slot.id);
    ids.add(slot.id);
    assert.equal(slot.y, levels[floor], slot.id);
    assert(!others.some(other => contains(other.footprint, slot)), slot.id);
    if (floor > 0) assert(!contains(LAYOUT.elevator, slot), slot.id);
    slots.push(slot);
  }
}
const beds=slots.filter(s=>s.action==="Sleep" && s.id.startsWith("bed_"));
assert.deepEqual(beds.map(s=>s.resident).sort(),["chii","gemini","gpt","grok"]);
assert(beds.every(s=>s.lieTarget));
assert.equal(new Set(beds.map(s=>JSON.stringify(s.lieTarget))).size,4);
assert.equal(seatsOf("studio_work_table").length, 4);
assert.equal(seatsOf("courtyard_meeting_table").length, 4);
assert.equal(slots.find(s => s.id === "kitchen_stove_slot").x, STOVE_X);

// 用实际网格的世界包围盒复核摆位，避免只校验与模型脱节的配置数字。
const material = new THREE.MeshStandardMaterial();
const palette = new Proxy({}, { get: () => material });
const { groups } = buildFurniture(palette);
const { groups: yard } = buildCourtyardDecor(palette);
const floors = [yard.furn_courtyard, groups.furn_1f, groups.furn_2f, groups.furn_3f];
const asBoxes = group => {
  group.updateMatrixWorld(true);
  const list = [];
  group.traverse(mesh => {
    if (mesh.isMesh) list.push(new THREE.Box3().setFromObject(mesh, true));
  });
  return list;
};
const boxes=floors.map(asBoxes);
const activeFloors=buildFurniture(createMaterials(2),{fullCollection:true}).groups;
const diningBoxes=asBoxes(activeFloors.furn_1f);
const studioBoxes=asBoxes(activeFloors.furn_2f);
const near = (a, b) => Math.abs(a - b) < 1e-5;
const covers = (box, x, z) => box.min.x < x && x < box.max.x && box.min.z < z && z < box.max.z;
for (const item of FURNITURE_CATALOG) {
  for (const slot of item.slots) {
    if (slot.action === "Sleep") {
      assert(asBoxes(activeFloors["furn_"+item.floor+"f"]).some(b => covers(b, slot.lieTarget.x, slot.lieTarget.z)
        && near(b.max.y, slot.y + slot.bedHeight)), slot.id);
    } else if (slot.seatHeight && item.id.endsWith("table")) {
      assert((item.id==="dining_table"?diningBoxes:item.id==="studio_work_table"?studioBoxes:boxes[item.floor]).some(b => covers(b, slot.x, slot.z)
        && near(b.max.y, slot.y + slot.seatHeight)), slot.id);
    }
  }
}
for (const slot of seatsOf("tea_low_table")) {
  assert(boxes[1].some(b => covers(b, slot.x, slot.z)
    && near(b.max.y, FLOOR_Y.f1 + SEAT_HEIGHTS.cushion)
    && near(b.min.y, FLOOR_Y.f1)), "cushion needs full floor contact: " + slot.id);
}
for (const { min, max } of boxes[1]) {
  if (min.z < -2.3 && min.x < -0.5 && max.y > FLOOR_Y.f1 + 0.90) {
    assert((min.x >= -3.401 && max.x <= -2.699) || min.x >= -.73, "kitchen window");
  }
  if (min.z < -3 && max.y > FLOOR_Y.f1 + 0.04) {
    assert(max.x <= 2.00001 || min.x >= 3.02499, "tea room aisle");
  }
}
// 按 shell.ts 的门洞和门扇尺寸检查室内一侧净空，贴地的地毯不挡路。
const entrances = [
  [1, "主门", 0.025, 1.075, 2.3, 2.9],
  [1, "厨房侧门", -3.6, -2.625, -0.95, -0.05],
  [1, "花房东口", -1.4, -1, 0.85, 1.75],
  [1, "餐厅至茶室", 1.5, 2.5, -3.4, -2.4],
  [1, "茶室北门", 1.3, 2.3, -5.15, -4.575],
  [2, "卧室 A 移门", 1.35, 1.85, 1.85, 2.75],
  [2, "卧室 A 阳台门", 1.85, 2.85, 2.325, 2.9],
  [2, "露台内开门", -1.2, -0.4, 0.85, 2.45],
];
for (const [floor, name, x0, x1, z0, z1] of entrances) {
  for (const { min, max } of boxes[floor]) {
    if (max.y < levels[floor] + 0.04 || min.y > levels[floor] + 1.85) continue;
    assert(!overlap({ x0, x1, z0, z1 }, { x0: min.x, x1: max.x, z0: min.z, z1: max.z }), name);
  }
}
const trees = floors[0].children.filter(o => o.name==="courtyard_specimen_tree");
assert.equal(trees.length, 4);
for (const tree of trees) {
  const { min, max } = new THREE.Box3().setFromObject(tree, true);
  const { fence } = LAYOUT;
  assert(near(min.y, 0) && min.x >= fence.x0 && max.x <= fence.x1 &&
    min.z >= fence.z0 && max.z <= fence.z1, "tree outside lawn");
  assert(!overlap({ x0: min.x, x1: max.x, z0: min.z, z1: max.z },
    { x0: 2.2, x1: 4.5, z0: 4.7, z1: 6.4 }), "tree × dining platform");
}
const pole = boxes[0].find(b => b.max.y - b.min.y > 2 && b.max.x - b.min.x < 0.06);
assert(pole && covers(pole, 3.35, 5.55), "umbrella center");
assert(boxes[0].some(b => covers(b, 3.35, 5.55) && near(b.max.y, pole.min.y)), "umbrella base");
// Prototype opt-in must not change the regular room or approach slot.
assert.equal(groups.furn_1f.getObjectByName("dining_low_chair_prototype"), undefined);
const prototype = DINING_LOW_CHAIR_PROTOTYPE;
const sample = buildFurniture(palette, {lowDiningChair: true}).groups.furn_1f;
sample.updateMatrixWorld(true);
const sampleChair = sample.getObjectByName("dining_low_chair_prototype");
const tableTop = sample.getObjectByName("dining_prototype_reference_tabletop");
const plate = sample.getObjectByName("dining_plate_" + prototype.slotId);
assert(sampleChair && tableTop && plate);
assert.equal(sample.getObjectByName("f1_adjacent_kitchen_dining").children.filter(o => o.name === "dining_low_chair_prototype").length, 1);
assert(near(sampleChair.position.x, prototype.seatedOrigin.x));
assert(near(sampleChair.position.z, prototype.seatedOrigin.z));
const direction = new THREE.Vector3(0,0,1).transformDirection(sampleChair.matrixWorld);
assert(near(direction.x,1) && near(direction.z,0));
const seatBox = new THREE.Box3().setFromObject(sampleChair.getObjectByName("usable_seat"), true);
const seatSize = seatBox.getSize(new THREE.Vector3());
assert(near(seatBox.max.y - FLOOR_Y.f1, 0.28));
assert(near(seatSize.z, 0.30) && near(seatSize.x, 0.245));
const frameBox = new THREE.Box3().setFromObject(sampleChair.getObjectByName("seat_frame"), true);
const frameSize = frameBox.getSize(new THREE.Vector3());
assert(near(frameSize.z, 0.35) && near(frameSize.x, 0.30));
const plateBox = new THREE.Box3().setFromObject(plate, true), tabletopBox = new THREE.Box3().setFromObject(tableTop, true);
assert(plateBox.min.x > tabletopBox.min.x && plateBox.max.x < tabletopBox.max.x);
assert(plateBox.min.z > tabletopBox.min.z && plateBox.max.z < tabletopBox.max.z);
assert(near(plateBox.min.y, tabletopBox.max.y) && near(tabletopBox.max.y - FLOOR_Y.f1, 0.56));
assert(near(plate.getWorldPosition(new THREE.Vector3()).x - sampleChair.getWorldPosition(new THREE.Vector3()).x, 0.377));
assert(near(tabletopBox.min.x - sampleChair.getWorldPosition(new THREE.Vector3()).x, 0.275));
const target = prototype.tableReachAnchor;
assert(covers(plateBox,target.x,target.z) && near(target.y,plateBox.max.y));
assert(near(tabletopBox.min.x - frameBox.max.x, 0.125) && frameBox.max.y < tabletopBox.min.y);
const approach = prototype.standingApproach;
const chairBox = new THREE.Box3().setFromObject(sampleChair,true);
assert(!covers(chairBox, approach.x, approach.z));
assert(approach.z < chairBox.min.z && approach.x < tabletopBox.min.x);
assert(!blockers.some(item => item.floor === 1 && contains(item.footprint,approach)));
for (const part of sample.getObjectByName("f1_adjacent_kitchen_dining").children.filter(o => o.name === "dining_prototype_reference_tableleg")) {
  assert(!chairBox.intersectsBox(new THREE.Box3().setFromObject(part,true)));
}
// Review-only antiques: same furniture centers/heights and table footprint.
const study = buildFurniture(palette, {lowDiningChair:true,diningDesign:true}).groups.furn_1f;
study.updateMatrixWorld(true);
const rose = study.getObjectByName("dining_low_chair_prototype");
const sage = study.getObjectByName("dining_sage_bistro_chair");
const studyTable = study.getObjectByName("dining_prototype_reference_tabletop");
assert(rose && sage && studyTable);
assert(near(rose.position.x,prototype.seatedOrigin.x) && near(rose.position.z,prototype.seatedOrigin.z));
const eastSlot = {x:3.17,z:-.45}; // historic optional long-table fixture
assert(near(sage.position.x,eastSlot.x) && near(sage.position.z,eastSlot.z));
const mins = new THREE.Box3().setFromObject(studyTable,true);
assert(mins.min.distanceTo(tabletopBox.min)<1e-5 && mins.max.distanceTo(tabletopBox.max)<1e-5);
const airyPlate=study.getObjectByName("dining_plate_"+prototype.slotId);
assert(airyPlate);
const airyPlateBox = new THREE.Box3().setFromObject(airyPlate,true);
assert(near(airyPlateBox.min.y,mins.max.y),"glazed saucer physically rests on the tabletop");
assert(near(airyPlateBox.max.y,prototype.tableReachAnchor.y),"rim is at the recorded marker height");
assert(airyPlateBox.min.x>mins.min.x && near(airyPlate.position.x,prototype.plate.worldX));

for(const chair of [rose, sage]) {
  const seat = new THREE.Box3().setFromObject(chair.getObjectByName("usable_seat"),true);
  assert(near(seat.max.y-FLOOR_Y.f1,DINING_SEAT_HEIGHT));
  let feet=0;
  for(const part of chair.children) {
    if(part.name.startsWith("leg_")) {
      const geo = new THREE.Box3().setFromObject(part,true);
      assert(near(geo.min.y,FLOOR_Y.f1));
      feet++;
    }
  }
  assert.equal(feet,4);
  assert(!chair.getObjectByName("oval_back_frame"));
}
const roseSeat = new THREE.Box3().setFromObject(rose.getObjectByName("usable_seat"),true);
assert(near(roseSeat.max.x-roseSeat.min.x,.245) && near(roseSeat.max.z-roseSeat.min.z,.3));
// World X/Z bounding boxes are no larger than their approved prototype counterparts.
const referenceRose = sampleChair;
const referenceSage = sample.getObjectByName("f1_adjacent_kitchen_dining").children.find(o=>o.isGroup && near(o.position.x,eastSlot.x)
    && near(o.position.z,eastSlot.z));
assert(referenceSage);
for(const [next, prev] of [[rose,referenceRose],[sage,referenceSage]]) {
  const a = new THREE.Box3().setFromObject(next,true), b = new THREE.Box3().setFromObject(prev,true);
  assert(a.min.x >= b.min.x-1e-6 && a.max.x <= b.max.x+1e-6);
  assert(a.min.z >= b.min.z-1e-6 && a.max.z <= b.max.z+1e-6);
}

const back = rose.children.filter(p=>p.name.startsWith("back_stile") || p.name.startsWith("worn_cap"));
assert.equal(back.length,4);
for(const part of back) {
  const extent=new THREE.Box3().setFromObject(part,true);
  assert(extent.max.y-FLOOR_Y.f1<.445,"no tall structure behind the rose sitter's head");
  assert(extent.min.z > rose.position.z+.075 || extent.max.z < rose.position.z-.075,
    "keep continuous middle air gap in the low split back");
}
console.log(`Furniture OK: ${blockers.length} footprints, ${slots.length} slots`);
