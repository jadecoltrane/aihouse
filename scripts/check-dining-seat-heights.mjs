#!/usr/bin/env bun
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createMaterials } from "../client/src/house/materials.ts";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { FURNITURE_CATALOG, SEAT_HEIGHTS } from "../client/src/house/furnitureConfig.ts";
import { DINING_SEAT_HEIGHT } from "../client/src/house/firstFloorLayout.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";

const near = (a,b) => Math.abs(a-b)<1.e-6;
const palette = createMaterials();
// All four one-floor dining cushions must match their interaction seat height in every render path.
assert.equal(DINING_SEAT_HEIGHT, .28);
const diningIdSet = FURNITURE_CATALOG.find(item => item.id === "dining_table").slots;
assert.equal(diningIdSet.length, 4);
for (const slot of diningIdSet) assert.equal(slot.seatHeight, DINING_SEAT_HEIGHT);
assert.equal(SEAT_HEIGHTS.chair, .34); // unrelated desk, terrace and outdoor chairs stay unchanged.
for (const flags of [{}, {lowDiningChair:true}, {diningDesign:true}, {salonDining:true}, {fullCollection:true}]) {
  const {furn_1f} = buildFurniture(palette, flags).groups;
  furn_1f.updateMatrixWorld(true);
  const tableArea = furn_1f.getObjectByName("f1_adjacent_kitchen_dining");
  assert(tableArea);
  const pads = [];
  tableArea.traverse(o => { if (o.name === "usable_seat") pads.push(o); });
  assert.equal(pads.length, 4, JSON.stringify(flags));
  for (const pad of pads) {
    const bounds = new THREE.Box3().setFromObject(pad, true);
    assert(near(bounds.max.y - FLOOR_Y.f1, DINING_SEAT_HEIGHT), JSON.stringify(flags));
  }
}
console.log("Dining seats OK: four 0.28 m seats across five render variants, including fullCollection, and four matching interaction slots.");
