import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { FLOOR_FINISH,floorFinishUv } from "../client/src/house/floorFinishes.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";

globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({maxAniso:2});
villa.group.updateMatrixWorld(true);
const down=(floor,x,z,dy=.8)=>{
  const cast=new T.Raycaster(new T.Vector3(x,FLOOR_Y[floor]+dy,z),new T.Vector3(0,-1,0));
  return cast.intersectObject(villa.groups["slab_"+floor.at(1)+"f"],true);
};
function surface(f,x,z,tex){
  const uu=down(f,x,z).filter(o=>Math.abs(o.point.y-FLOOR_Y[f])<1e-5 && o.object.material.map?.name===tex);
  assert.equal(uu.length,1,`${f} ${x},${z} has exactly one original finished top surface`);
  const [u,v]=floorFinishUv(x,z);
  assert(Math.abs(uu[0].uv.x-u)<1e-6 && Math.abs(uu[0].uv.y-v)<1e-6);
  assert.equal(uu[0].object.material.emissive.getHex(),0);
  return uu[0].object.material.map;
}
const ground="villa_partitioned_ground_floors", upper="villa_greige_wide_oak";
const seam=FLOOR_FINISH.kitchenX;
const a=surface("f1",seam-.02,-1.17,ground); // kitchen side of existing threshold
const b=surface("f1",seam+.02,-1.17,ground); // dining side, same projected atlas
assert.equal(a,b);
surface("f1",-1.82,.58,ground); // sunroom; keep its arc geometry
surface("f1",2.5,1.48,ground); // dining/living
surface("f1",1.93,-4.04,ground); // tea extension shares world projection
surface("f2",-1.8,-1.89,upper);
surface("f2",1.5,-2.15,upper);
surface("f3",1.5,-2.15,upper);
surface("f3",.88,-1.25,upper); // tile seam around the existing aperture
for(const f of ["f2","f3"])assert.equal(down(f,.91,-1.97).length,0,`${f} keeps the physical lift hole`);
const terrace=down("f2",-2.05,1.37).find(o=>Math.abs(o.point.y-FLOOR_Y.f2)<1e-5);
assert(terrace?.object.material.map && terrace.object.material.map.name!==upper,"exterior terrace keeps its own tiles");
assert(villa.stats().drawCalls<=150);
villa.dispose();
console.log("Floor finishes OK: exact top-face UVs, one surface, unchanged slab heights and lift apertures, terrace kept separate.");
