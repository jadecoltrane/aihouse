import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildManorSteps,MANOR_STEPS} from "../client/src/house/porchSteps.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
const m=createMaterials(2),g=buildManorSteps(m);
g.updateMatrixWorld(true);
const top=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0)).intersectObject(g,true)[0]?.point.y;
for(const x of [-.41,.55,1.52]){
  for(const [z,y] of [[3.76,.45],[4.075,.3375],[4.23,.225],[4.44,.1125]])
    assert(Math.abs(top(x,z)-y)<.00002,"unobstructed level treads");
}
for(const x of [-.26,1.36]){
  for(const dx of [-.18,.18])for(const z of [3.585,3.945]){
    assert(Math.abs(top(x+dx,z)-.45)<.00002,"each column base corner is fully supported");
  }
}
const flowers=g.children.filter(o=>o.name==="manor_hydrangea_urn");
assert.equal(flowers.length,2);
for(const [i,f] of flowers.entries()){
 const b=new T.Box3().setFromObject(f,true);
 assert(Math.abs(b.min.y-.38)<1e-5&&b.max.y>1.04);
 assert(i?b.min.x>1.66:b.max.x<-.55,"urns leave ample width at foot of stairs");
}
for(const group of Object.values(buildCourtyardDecor(m,true).groups))
  assert(!group.getObjectByName("botanical_clipped_accent"));
assert(Math.abs(MANOR_STEPS.front[3][0]-4.51)<.007,"lower step lines up with unchanged central path");
console.log("Manor steps: flush threshold and tread heights, grounded symmetrical urns, clear approach.");
