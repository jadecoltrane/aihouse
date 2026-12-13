import assert from "node:assert/strict";
import {BufferGeometry,Float32BufferAttribute} from "three";
import {overviewIndices} from "../client/src/house/overviewIndices.ts";

const geometry=new BufferGeometry();
// A bevel precedes the cabinet face in batch order. The flat face must
// keep its depth, even when the bevel corner falls in the same cell.
const vertices=[
  [0,0,.009],[.05,0,.009],[0,.05,.009],
  [0,0,0],[.6,0,0],[0,.5,0],
  [1,0,0],[1.05,0,0],[1,.05,0],
  [1.05,.001,0],[1,.051,0],[1,.001,0],
  [1,.05,0],[1.05,0,0],[1,0,0],
];
geometry.setAttribute("position",new Float32BufferAttribute(vertices.flat(),3));
geometry.setAttribute("color",new Float32BufferAttribute(vertices.flat().map(()=>1),3));
const index=overviewIndices(geometry,0,vertices.length);
assert.deepEqual([...index.slice(3,6)],[3,4,5],"planar face stays flat");
assert.equal(index.length,12,"drop a repeated winding, preserve the reverse side");
geometry.dispose();
console.log("Stable mobile panel depth and winding.");
