import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {westLowRoofY} from "../client/src/house/villaConfig.ts";
const m=createMaterials(2),s=buildShell(m);
const w=s.wall_2f_w;
w.updateMatrixWorld(true);
const wall=w.getObjectByName("west_raked_outer_wall");
assert(wall);
const p=wall.geometry.getAttribute("position");
for(let i=0;i<p.count;i++){
 const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(wall.matrixWorld);
 assert(v.y<=westLowRoofY(v.z)-.017,"wall stays under tile slope");
}
const south=s.wall_2f_s;
assert(!south.getObjectByName("terrace_white_eave"),"redundant canopy removed");
south.updateMatrixWorld(true);
const mx=new T.Matrix4(),pos=new T.Vector3();
let found=0;
south.traverse(o=>{
 if(o.name!=="facade_fairy_beads")return;
 for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,mx);pos.setFromMatrixPosition(mx).applyMatrix4(o.matrixWorld);
   if(pos.x< -1.36&&pos.z>.48&&pos.z<.60){
     assert(pos.y+.022<westLowRoofY(pos.z)-.04,"beads below eave");
     found++;
   }
 }
});
assert(found>10,"terrace beads retained");
let tile;
s.slab_2f.traverse(o=>{if(o.material?.map?.name==="balcony_cream_rosettes")tile=o.material;});
assert(tile&&tile.emissiveMap===tile.map&&tile.emissiveIntensity===.10);
console.log("Raked west wall, clean terrace eave, brighter rosette tiles.");
