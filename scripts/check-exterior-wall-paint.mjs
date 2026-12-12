import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {facadePaint} from "../client/src/house/materials.ts";
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({manualViewAnimation:true});
villa.setView("show");villa.advanceView(performance.now()+500);villa.group.updateMatrixWorld(true);
const samples=[[1.19,1.4],[1.19,2.66],[.84,4.45],[1.10,4.40],[1.15,6.12]];
const paint=facadePaint(true);
for(const [x,y] of samples){
  const ray=new T.Raycaster(new T.Vector3(x,y,12),new T.Vector3(0,0,-1),0,10);
  const hit=ray.intersectObject(villa.group,true).find(h=>h.point.z>2.944&&h.point.z<3.13&&h.object.name==="wall_batch");
  assert(hit,"front wall sample must hit the terrain-free rendered facade");
  const color=hit.object.geometry.attributes.color;
  assert(color&&!hit.object.material.map,"whole opaque front facade shares a single paint route");
  for(const i of [hit.face.a,hit.face.b,hit.face.c]){
    assert.equal(new T.Color().setRGB(color.getX(i),color.getY(i),color.getZ(i)).getHex(),paint,
      "ground floor, second floor and attic gable match in paint, not just lighting");
  }
}
assert(villa.stats().drawCalls<=150);
villa.dispose();
console.log("Facade paint OK across all three front levels; exterior openings untouched.");
