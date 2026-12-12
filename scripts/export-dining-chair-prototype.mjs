// Export the meshes built by buildFurniture, not idealized collision geometry.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { DINING_LOW_CHAIR_PROTOTYPE as config } from "../client/src/house/furnitureConfig.ts";

const dst = resolve(process.argv[2] ?? "dining-chair-fixture");
mkdirSync(dst, { recursive: true });
const material = new THREE.MeshStandardMaterial();
const diningDesign = process.argv.includes("--airy");
const { groups } = buildFurniture(new Proxy({}, {get:()=>material}), { lowDiningChair: true, diningDesign });
const floor = groups.furn_1f;
floor.updateMatrixWorld(true);
const chair = floor.getObjectByName("dining_low_chair_prototype");
assert(chair?.isGroup);
const { x,y,z } = config.seatedOrigin;
assert(chair.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(x,y,z)) < 1e-6);
assert(new THREE.Vector3(0,0,1).transformDirection(chair.matrixWorld).distanceTo(new THREE.Vector3(1,0,0)) < 1e-6);
const inverse = chair.matrixWorld.clone().invert();
const table = floor.children.filter(mesh=>mesh.isMesh && (
  mesh.name === "dining_prototype_reference_tabletop" ||
  mesh.name === "dining_prototype_reference_tableleg" ||
  mesh.name === "dining_plate_" + config.slotId
));
assert.equal(table.length,6);
function dump(name, parts) {
  const rows = ["# Exact rendered mesh in chair-local H units: +X right, +Y up, +Z forward; floor y=0."];
  const shapes = [];
  let nextVertex=1, nextFace=1;
  for(const [i,mesh] of parts.entries()) {
    const id = mesh.name + (mesh.name.endsWith("tableleg") ? "_"+i : "");
    const m = new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position, index=mesh.geometry.index;
    const extent = new THREE.Box3(); const p = new THREE.Vector3();
    rows.push("o "+id);
    for(let j=0;j<pos.count;j++) {
      p.fromBufferAttribute(pos,j).applyMatrix4(m);extent.expandByPoint(p);
      rows.push("v "+p.toArray().map(x=>Number(x.toFixed(9))).join(" "));
    }
    const count = index?.count ?? pos.count;
    for(let j=0;j<count;j+=3) {
      rows.push("f "+[0,1,2].map(k=>nextVertex+(index ? index.getX(j+k) : j+k)).join(" "));
    }
    shapes.push({id, min:extent.min.toArray(), max:extent.max.toArray(), firstVertex:nextVertex,
      vertexCount:pos.count, firstFace:nextFace, triangleCount:count/3});
    nextVertex+=pos.count; nextFace+=count/3;
  }
  writeFileSync(resolve(dst,name+".obj"),rows.join("\n")+"\n");
  return shapes;
}
const chairParts = chair.children.filter(x=>x.isMesh);
const components = dump("dining-low-chair-chair-local",chairParts);
const fitted = dump("dining-low-chair-and-table-chair-local",[...chairParts,...table]);
writeFileSync(resolve(dst,"dining-low-chair-components.json"),JSON.stringify({
  configuration:config, style:diningDesign ? "airy split-back rose" : "original oval-back", localAxes: {x:"+right",y:"+up",z:"+forward towards dining table"},
  chairLocalToWorldColumnMajor:chair.matrixWorld.toArray(),
  collisionModel:"Triangles from live buildFurniture preview; seat is rigid; floor plane Y=0 is implicit; remaining room furniture excluded.",
  localContacts: {
    standingApproach: new THREE.Vector3(...["x","y","z"].map(axis=>config.standingApproach[axis]))
      .applyMatrix4(inverse).toArray(),
    tableReachAnchor: new THREE.Vector3(...["x","y","z"].map(axis=>config.tableReachAnchor[axis]))
      .applyMatrix4(inverse).toArray(),
  },
  fileComponents:{"dining-low-chair-chair-local.obj":components,"dining-low-chair-and-table-chair-local.obj":fitted},
},null,2)+"\n");
