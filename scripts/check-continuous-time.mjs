import assert from "node:assert/strict";
import {clockWeights,singlePhase,mixWeights} from "../client/src/house/continuousEnvironment.ts";
const start=new Date(2026,11,14,0,0,0);
const at=(h,m=0)=>new Date(2026,11,14,h,m,0);
for(const [h,p] of [[0,"night"],[7,"morning"],[11,"day"],[15,"day"],[18,"dusk"],[20,"night"]])assert.deepEqual(clockWeights(at(h)),singlePhase(p));
assert.deepEqual(clockWeights(at(19)),mixWeights(singlePhase("dusk"),singlePhase("night"),.5));
assert.deepEqual(clockWeights(at(24)),clockWeights(start));
let prev=clockWeights(start);
for(let s=1;s<=86400;s++){
  const w=clockWeights(new Date(start.getTime()+s*1000));
  assert.ok(w.every(x=>x>=0&&x<=1));
  assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);
  assert.ok(w.every((x,i)=>Math.abs(x-prev[i])<.001));
  prev=w;
}
console.log("Continuous sky weights: anchor points, interpolation, midnight and 86400 one-second steps passed");
