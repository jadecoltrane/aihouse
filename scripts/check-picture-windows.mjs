import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
const m=createMaterials(2);const shell=buildShell(m);
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
for(const [id,name,dir] of [
 ["w1f_s_dining","wall_1f_s","south"],
 ["w2f_w_studio","wall_2f_w","west"],
]){
 const w=WINDOWS.find(w=>w.id===id); const g=shell[name];g.updateMatrixWorld(true);
 const hits=(offset,y)=>new THREE.Raycaster(
  dir==="south"?v(w.center+offset,y,3.55):v(-4.17,y,w.center+offset),
  dir==="south"?v(0,0,-1):v(1,0,0),0,.85,
 ).intersectObject(g,true);
 const y=w.sillY+.15; const side=w.width/2-.07;
 for(const dx of [-side,-.32,0,.32,side]){
  for(const level of [y,w.sillY+.50,w.sillY+.95]){
   const hs=hits(dx,level);
   assert(hs.length>0&&hs.every(h=>h.object.material===m.glass),id+" single clear pane "+dx+" "+level);
  }
 }
 for(const [offset,Y] of [[0,w.sillY-.07],[w.width/2+.085,y],[0,w.sillY+w.height+.08]]) {
  assert(hits(offset,Y).some(h=>h.object.material===m.wall),id+" surrounding masonry");
 }
 const nearTopEdge=hits(side,w.sillY+w.height-.07);
 if(dir==="south")assert(nearTopEdge.some(h=>h.object.material===m.wall),"dining has a real shallow arch");
 else assert(nearTopEdge.some(h=>h.object.material===m.glass)&&!nearTopEdge.some(h=>h.object.material===m.wall),"studio has a real flat head");
 assert(hits(0,w.sillY+w.height-.08).some(h=>h.object.material===m.glass),"opening retained at center top");
}
console.log("Picture windows OK: low sightlines, clear pane, masonry piers and head profiles");
