import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildElevator } from "../client/src/house/elevator.ts";
import { buildVilla } from "../client/src/house/index.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { FLOOR_Y, LAYOUT } from "../client/src/house/villaConfig.ts";

const mats = createMaterials();
const G = buildElevator(mats);
const shaft = G.elevator_shaft, el = LAYOUT.elevator;
shaft.updateMatrixWorld(true);
const b = new T.Box3().setFromObject(shaft, true);
const eps = .00001;
assert(b.min.x >= el.x0 - .055 - eps && b.max.x <= el.x1 + .055 + eps);
assert(b.min.z >= el.z0 - .055 - eps && b.max.z <= el.z1 + .055 + eps);
assert(Math.abs(b.min.y - FLOOR_Y.f1) < eps && b.max.y <= 7.15 + eps);
assert.equal(shaft.userData.neverCut, true);
assert.equal(mats.elevatorTrim.metalness, 0);
assert(mats.elevatorTrim.roughness >= .8);
assert.equal(mats.elevatorTrim.color.getHex(),0xf5ede5,"primary silhouette stays cream, not dark");
assert(G.elevator_f3.getObjectByName("paris_lift_rounded_cornice"));

for (const n of [1, 2, 3]) {
  const f = G["elevator_f" + n];
  const attic = n === 3;
  assert.equal(f.parent, shaft);
  assert.equal(f.position.y, FLOOR_Y["f" + n]);
  assert.equal(f.userData.segment, true);
  const opening = f.getObjectByName(attic ? "paris_lift_east_entry" : "paris_lift_south_entry");
  assert(opening);
  assert.equal(opening.userData.openingWidth, attic ? .75 : .7);
  assert.equal(opening.userData.openingHeight, attic ? 1.5 : 1.85);
  assert.equal(opening.rotation.y, attic ? Math.PI / 2 : 0);
  assert.equal(opening.getWorldPosition(new T.Vector3())[attic ? "x" : "z"], (attic ? el.x1 : el.z1) + .008);
  assert(opening.getObjectByName("paris_lift_shallow_arch"),"upper frame has a visible segmental curve");
  assert(opening.getObjectByName("paris_lift_floor_plaque"));
  assert.equal(opening.children.filter(o=>o.name==="paris_lift_rose_inset").length,2);
  f.traverse(o=>{
    if (o.name==="paris_lift_painted_post" || o.name==="paris_lift_cream_center_stile") assert.equal(o.material,mats.elevatorTrim);
  });
  let glazing = 0;
  f.traverse(o => {
    if (!o.isMesh) return;
    assert.equal(o.castShadow, false);
    if (o.material !== mats.glassElevator) return;
    glazing++;
    assert.equal(o.renderOrder, 12);
    assert.equal(o.material.transparent, true);
    assert.equal(o.material.depthWrite, false);
  });
  assert.equal(glazing, 4);
}
const callbacks=new Map();
let handle=0, now=performance.now();
globalThis.requestAnimationFrame = fn => { callbacks.set(++handle,fn); return handle; };
globalThis.cancelAnimationFrame = id => callbacks.delete(id);
function step(){
  now += 1000;
  const pending=[...callbacks.values()];
  callbacks.clear();
  pending.forEach(fn=>fn(now));
}
const v = buildVilla();
for (const [view, expected] of [["open",[1,2,3]],["f1",[1]],["f2",[2]],["f3",[3]],["living",[1]],["studio",[2]]]){
  v.setView(view);
  step();
  assert.deepEqual([1,2,3].filter(n=>v.groups["elevator_f"+n].visible),expected,view);
}
assert(v.stats().drawCalls <= 150);
v.dispose();
console.log("Paris lift OK: original three levels and openings, shaft inside original envelope, transparent glazing, shadow-safe and cutaway visibility checked.");
