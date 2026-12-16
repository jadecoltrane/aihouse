import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {BoxGeometry, Mesh, MeshBasicMaterial} from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {captureSpatialScene} from "./check-spatial-reality.mjs";
import {checkAccessReservations, checkTeaDoorSweep} from "./spatial-interactions.mjs";
assert.deepEqual(checkAccessReservations(),[]);
const bad=structuredClone(FURNITURE_CATALOG);
const piano=bad.flatMap(x=>x.slots).find(s=>s.id==="study_piano_slot");
bad.push({id:"inserted_cabinet",floor:2,blocking:true,footprint:{x0:piano.x-.1,x1:piano.x+.1,z0:piano.z-.1,z1:piano.z+.1},slots:[]});
bad.find(x=>x.id==="dining_table").slots[0].seatHeight=.34;
assert(checkAccessReservations(bad).some(x=>x.startsWith("CLEARANCE study_piano_slot")));
assert(checkAccessReservations(bad).some(x=>x.startsWith("DIMENSION dining_")));
const villa=buildVilla({manualViewAnimation:true,onSpatialSnapshot(root,groups,slots){
  assert.deepEqual(checkTeaDoorSweep(root,groups,captureSpatialScene(root,groups,slots)),[]);
  const inWay=new Mesh(new BoxGeometry(.15,.66,.15),new MeshBasicMaterial());
  inWay.name="inserted_door_obstruction";
  inWay.position.set(1.63,.5,-2.67);
  groups.furn_1f.add(inWay);
  try {
    root.updateMatrixWorld(true);
    const issues=checkTeaDoorSweep(root,groups,captureSpatialScene(root,groups,slots));
    assert(issues.some(x=>x.startsWith("DOOR_SWEEP")&&x.includes("inserted_door_obstruction")),issues.join("\n"));
  } finally {
    inWay.removeFromParent();inWay.geometry.dispose();inWay.material.dispose();
  }
}});
villa.dispose();
console.log("Spatial interaction fixtures: real door swing, piano access and authored 0.28 m dining seats verified.");
