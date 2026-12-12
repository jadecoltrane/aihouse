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
assert.equal(mesh.material.isMeshLambertMaterial,true,"one lightweight opaque town material");
const attrs=mesh.geometry.attributes;
assert.equal(attrs.position.count,attrs.color.count);
assert(attrs.position.count/3 <= 9000,`modest surroundings triangle budget: ${attrs.position.count/3}`);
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
assert(near(hit(-.61,7.16),.016)&&near(hit(1.56,7.16),.016),"the surrounding ground stays off the gate approach");
for (const z of [7.40,8.36,8.62,9.02])for (const x of [-.18,.55,1.28]){
  assert(near(hit(x,z),.05,.019),"gate stays a clear walkable route");
}
for (const [x,z] of [[-6.7,5.5],[-9,4],[-10.5,7.9],[-14,8],[-17,6.2]]){
  assert(hit(x,z)<.62,"southwest viewing corridor has no tall objects");
}
for (const x of [-4,0,4,7,12]){
  for(const z of [10.60,11.35,12.343])assert(near(hit(x,z),.05,.006),"the cross street is continuous");
  assert(near(hit(x,12.63),.074,.012),"sidewalk meets street beside the shop fronts");
}
for (const [x,z] of [[.40,9.95],[.40,10.56],[.40,10.60],[7.76,10.52],[7.80,-9.5]])
  assert(near(hit(x,z),.05,.008),"gate lane and side road reach the junctions without a barrier");
for (const [x,z] of [[3.63,14.8],[6.71,15.1],[11.01,4.5],[-6.38,-11.2]])assert(hit(x,z)>1.1,"building clusters line the streets");
assert(hit(.55,14.91)<.50,"centre vista stays clear of buildings");

for(const [az,e,d] of [[200,10,28],[180,12,25],[225,12,15],[135,14,17],[90,10,25]]){
  const a=T.MathUtils.degToRad(az), b=T.MathUtils.degToRad(e);
  const eye=new T.Vector3(d*Math.cos(b)*Math.sin(a),3.5+d*Math.sin(b),.6-d*Math.cos(b)*Math.cos(a));
  for(const pt of [[.55,1.2,2.93],[-3.10,1.0,1.03],[2.73,2.85,2.5],[0,5.0,2.05]]){
    const ray=new T.Vector3(...pt).sub(eye);
    const intersections=new T.Raycaster(eye,ray.clone().normalize(),.10,ray.length()-.04).intersectObject(mesh,false);
    assert.equal(intersections.length,0,`town object does not obscure villa from azimuth ${az} at ${pt}`);
  }
}

globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla();
assert.equal(v.groups.exterior_neighborhood.children.length,1);
assert.equal(v.group.getObjectByName("sky_dome"),undefined);
assert(v.stats().drawCalls<150 && v.stats().triangles<300000);
v.dispose();
console.log("Neighborhood OK: exact gate connection, walkable cross streets, low clustered town, one opaque Lambert batch;",attrs.position.count/3,"triangles.");
