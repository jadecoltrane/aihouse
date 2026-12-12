import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials,applyPhaseToMaterials} from "../client/src/house/materials.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {FLOOR_Y, DOOR_H} from "../client/src/house/villaConfig.ts";
import {MANOR_STEPS} from "../client/src/house/porchSteps.ts";

const near=(a,b)=>Math.abs(a-b)<.0001;
const bounds=o=>new T.Box3().setFromObject(o,true);
const m=createMaterials(2,true);
const wall=buildShell(m).wall_1f_s;
wall.updateMatrixWorld(true);
const lamps=wall.getObjectByName("portico_lanterns");
assert(lamps.parent.userData.hideWhenCut,"fixtures must leave with the door");
const pendant=lamps.getObjectByName("portico_hanging_lantern");
assert(near(bounds(pendant).max.y,2.87),"attached to canopy underside");
assert(bounds(pendant).min.y>FLOOR_Y.f1+DOOR_H,"unobstructed overhead");
assert(pendant.children.some(n=>n.material===m.glass && n.userData.glassLayer==="outer"));
const pair=lamps.children.filter(o=>o.name==="portico_jamb_lamp");
assert.equal(pair.length,2);
for(const s of pair) {
  for(const mesh of s.children) if(mesh.material!==m.halo) {
    const box=bounds(mesh);
    assert(box.max.x<.025||box.min.x>1.075,"no fixture in clear door aperture");
  }
}
const stairs=buildCourtyard(m,true).courtyard.getObjectByName("portico_step_lights");
assert.equal(stairs.children.length,MANOR_STEPS.front.length);
for(const [i,[z,y]] of MANOR_STEPS.front.entries()){
  assert.equal(stairs.children[i].material,m.entryStrip);
  const b=bounds(stairs.children[i]);
  assert(near(b.max.z,z+.0115)&&b.min.z<=z && b.max.y<y-.023,"diffuser mounted under lip");
  assert(b.max.x-b.min.x<MANOR_STEPS.width);
}
let emitters=0;
for(const group of [lamps,stairs])group.traverse(o=>{
  assert(!o.isLight && !o.castShadow);
  if(o.material===m.lampWarm)emitters++;
});
assert.equal(emitters,3);
applyPhaseToMaterials(m,"day");
assert.equal(m.entryStrip.emissiveIntensity,0);
const daylight=m.lampWarm.emissiveIntensity;
applyPhaseToMaterials(m,"night");
assert(m.lampWarm.emissiveIntensity>daylight);
assert(m.entryStrip.emissiveIntensity>0 && m.entryStrip.emissiveIntensity<m.lampWarm.emissiveIntensity);
console.log("Portico lights OK: cut, headroom, glass, door, steps and shared dusk/night emission.");
