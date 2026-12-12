import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
function finish(mode){
 v.setView(mode);v.advanceView(performance.now()+550);v.group.updateMatrixWorld(true);
}
for(const view of ["show","daily"]){
 finish(view);
 for(const z of [-3.04,-2.94,-2.90,-2.86,-2.78])for(const y of [1.10,1.8,2.38]){
  const beam=new T.Raycaster(new T.Vector3(3.40,y,z),new T.Vector3(1,0,0),0,.30);
  const hit=beam.intersectObject(v.group,true).find(o=>o.object.name==="wall_batch");
  assert(hit&&Math.abs(hit.point.x-3.525)<.001,`continuous east corner at ${view} ${z}, ${y}`);
 }
}
v.dispose();
console.log("Tearoom joins the existing east wall in both full and daily cutaway views.");
