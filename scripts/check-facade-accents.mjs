import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildShell } from "../client/src/house/shell.ts";
import { buildCourtyard } from "../client/src/house/courtyard.ts";
import { buildVilla } from "../client/src/house/index.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { WINDOWS } from "../client/src/house/villaConfig.ts";
const mats=createMaterials(2);
const shell=buildShell(mats);
const [floor,east]=[shell.slab_2f,shell.wall_2f_e];
floor.updateMatrixWorld(true);east.updateMatrixWorld(true);
const bounds=o=>new T.Box3().setFromObject(o,true);
const belt=floor.getObjectByName("facade_front_east_belt");
assert(belt);
const band=bounds(belt);
assert(band.min.y>2.965 && band.max.y<3.052 && band.max.x<3.752 && band.max.z<3.05);
const pa=belt.geometry.getAttribute("position");
let joint=false;
for(let i=0;i<pa.count;i++)if(pa.getX(i)>3.73&&pa.getZ(i)>3.034)joint=true;
assert(joint,"front molding turns the corner rather than leaving a gap");
const boxes=[];
for(const w of WINDOWS.filter(w=>w.wall==="e2")){
 const x=east.getObjectByName("facade_box_"+w.id);assert(x);
 boxes.push(x);
 const b=bounds(x);
 assert(b.max.y<w.sillY-.015,"flowers and lip fully below opening");
 assert(b.min.x<3.675 && b.min.x>3.665 && b.max.x<3.96,"brackets attach to exterior skin");
 assert(b.min.z>w.center-w.width/2 && b.max.z<w.center+w.width/2);
 assert(x.parent.userData.hideWhenCut,"box disappears with wall windows in cutaway");
}
assert.equal(boxes.length,2);
const {courtyard}=buildCourtyard(mats,true);
courtyard.updateMatrixWorld(true);
const border=courtyard.getObjectByName("facade_foundation_flowers");
assert.deepEqual(border.children.map(o=>o.name),["facade_bed_17","facade_bed_39"],
  "remove the four east beds and the southeast corner island, not the two front entrance beds");
for(const island of border.children){
 const b=bounds(island);
 assert(Math.abs(b.min.y-.025)<.001,"soil actually rests on the lawn");
 assert(b.max.y<.62,"plantings do not rise to the ground-floor windows");
 const inFront=b.min.z>3.05&&b.max.z<3.67&&(b.max.x<-.25||b.min.x>1.40);
 assert(inFront,"approved walls only; no entrance or walkway encroachment");
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const scene=buildVilla();
const stats=scene.stats();
assert(stats.drawCalls<=150&&stats.triangles<=300000);
scene.dispose();
console.log("Front and east facade OK: continuous belt, two below-sill boxes, two flanking entrance beds, open approaches.",stats);
