import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { buildShell } from "../client/src/house/shell.ts";
import { STUDIO_BOARD } from "../client/src/house/sharedStudioBoard.ts";
const m=createMaterials(2);
const shell=buildShell(m);
const floor=buildFurniture(m,{fullCollection:true}).groups.furn_2f;
floor.updateMatrixWorld(true);
const mount=floor.getObjectByName("studio_wall_frame"),board=mount?.getObjectByName("studio_shared_whiteboard");
assert(board && mount.userData.hideWithWall==="wall_2f_s");
assert.equal(mount.children.length,1,"no hidden corkboard behind the new board");
const box=new T.Box3().setFromObject(board,true), size=box.getSize(new T.Vector3());
assert(size.x>.76*1.60 && size.y>.52*1.60,"significantly larger than the cork board");
assert(box.max.x<-1.24 && box.min.x>-3.52,"no trim or opening encroachment");
assert(box.min.z>.20 && box.max.z<.335,"attached to the inner wall, not in the walkway");
const wall=shell.wall_2f_s;
wall.updateMatrixWorld(true);
for(const x of [box.min.x+.02,box.max.x-.02]){
  const centerY=(box.min.y+box.max.y)*.5;
  const hit=new T.Raycaster(new T.Vector3(x,centerY,.20),new T.Vector3(0,0,1),0,.22)
    .intersectObject(wall,true).some(hit=>Math.abs(hit.point.z-.325)<.006);
  assert(hit,"the larger board still mounts flush to the solid studio wall");
}
for(const tint of ["pink","yellow","mint","lavender","ink","berry","blue"]){
  const layer=board.getObjectByName("whiteboard_layer_"+tint);
  assert(layer && !layer.castShadow);
  const normals=layer.geometry.getAttribute("normal");
  for(let i=0;i<normals.count;i++)assert(normals.getZ(i)>.99,"artwork faces the studio");
}
console.log("Shared studio board OK: 1.27 × .86, seven art layers, on solid wall and cutaway-linked.");
