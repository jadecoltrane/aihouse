import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildNeighborhood } from "../client/src/house/neighborhood.ts";
import { buildVilla } from "../client/src/house/index.ts";

const world=buildNeighborhood();
assert.equal(world.children.length,1,"props and continuous terrain share a single batch");
const mesh=world.children[0];
assert.equal(mesh.castShadow,false);
assert.equal(mesh.material.vertexColors,true);
const attrs=mesh.geometry.attributes;
assert.equal(attrs.position.count,attrs.color.count);
assert(attrs.position.count/3 <= 7500,`modest surroundings triangle budget: ${attrs.position.count/3}`);
assert(attrs.color.array.every(Number.isFinite));
world.updateMatrixWorld(true);
const hit=(x,z)=>{
  const ray=new T.Raycaster(new T.Vector3(x,15,z),new T.Vector3(0,-1,0));
  return ray.intersectObject(mesh,false)[0]?.point.y;
};
const near=(a,b,e=.001)=>Math.abs(a-b)<e;
for (const x of [-.25,-.19,.55,1.26,1.35]){
  assert(near(hit(x,7.151),.05),`limestone matches existing gate approach at x=${x}`);
}
assert(near(hit(-.61,7.16),.016)&&near(hit(1.56,7.16),.016),"meadow begins beside approach, not across it");
for (const z of [7.40,8.36,8.62,9.02])for (const x of [-.18,.55,1.28]){
  assert(near(hit(x,z),.05,.019),"gate stays a clear walkable route");
}
for (const [x,z] of [[-6.7,5.5],[-9,4],[-10.5,7.9],[-14,8],[-17,6.2]]){
  assert(hit(x,z)<.62,"southwest viewing corridor has no tall objects");
}
assert(hit(-9.4,-10.8)>1.1&&hit(8.95,-10.45)>1.1,"low gables appear at the rear edge");

globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla();
assert.equal(v.groups.exterior_neighborhood.children.length,1);
assert.equal(v.group.getObjectByName("sky_dome"),undefined);
assert(v.stats().drawCalls<150 && v.stats().triangles<300000);
v.dispose();
console.log("Neighborhood OK: exact gate seam and walking width, clear southwest camera corridor, low rear gables, one batched render.");
