import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell,UPPER_CORNICE} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const m=createMaterials(2),s=buildShell(m);
const sides={front:s.wall_2f_s,east:s.wall_2f_e,north:s.wall_2f_n};
const bounds={};
for(const [side,wall] of Object.entries(sides)){
 wall.updateMatrixWorld(true);
 const beam=wall.getObjectByName("upper_cornice_"+side);
 assert(beam&&beam.parent.userData.hideWhenCut);
 const b=bounds[side]=new T.Box3().setFromObject(beam);
 const matrix=new T.Matrix4(),p=new T.Vector3();
 let n=0;
 for(const child of beam.parent.children){
   if(child.name!=="facade_fairy_beads")continue;
   for(let i=0;i<child.count;i++){
     child.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix).applyMatrix4(child.matrixWorld);
     if(Math.abs(p.y-(b.min.y-.015))>.001)continue;
     assert(p.x>=b.min.x&&p.x<=b.max.x&&p.z>=b.min.z&&p.z<=b.max.z,"bulb under its beam footprint");
     assert(b.distanceToPoint(p)<.022,"bulb physically touches trim");n++;
   }
 }
 assert(n>10,side+" supported lights");
}
assert(Math.abs(bounds.front.min.z-bounds.east.max.z)<1e-5);
assert(Math.abs(bounds.north.max.z-bounds.east.min.z)<1e-5);
assert(Math.abs(bounds.front.max.x-bounds.east.max.x)<1e-5);
for(const side of ["east","north"]){
 assert(Math.abs(bounds.front.min.y-bounds[side].min.y)<1e-5,"no height step at corners");
 assert(Math.abs(bounds.front.max.y-bounds[side].max.y)<1e-5);
}
assert.equal(UPPER_CORNICE.front.x0,-1.2);
console.log("Continuous upper cornice and supported light rows.");
