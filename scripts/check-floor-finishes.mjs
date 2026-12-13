import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { FLOOR_FINISH,floorFinishUv,isKitchenFinish } from "../client/src/house/floorFinishes.ts";
import { ATTIC_BATH_FLOOR,isAtticBathFloor } from "../client/src/house/atticBathFinish.ts";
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
const a=surface("f1",seam-.02,-1.92,ground); // kitchen side of existing threshold
const b=surface("f1",seam+.02,-1.92,ground); // dining side, same projected atlas
assert.equal(a,b);
for(const [x0,x1,z0,z1] of [
  [-3.45,-.55,-2.79,-2.23], // range, sink and north base cabinet
  [-3.49,-2.89,-1.625,-1.025], // fridge and western task access
  [-2.25,-1.35,-1.35,-.75], // island
]){
  for(const x of [x0,x1])for(const z of [z0,z1])assert(isKitchenFinish(x,z),[x,z]);
}
for(const [x,z] of [[-.5,-1.5],[-1.25,-1.1],[-1.34,-.63],[-.39,-.21],[-.889,-.709],[-2.7,-.54]])
  assert(!isKitchenFinish(x,z),[x,z]); // dining chair pull area stays parquet
assert(FLOOR_FINISH.kitchenBorder<=.035);
surface("f1",-1.82,.58,ground); // sunroom; keep its arc geometry
surface("f1",2.5,1.48,ground); // dining/living
surface("f1",1.93,-4.04,ground); // tea extension shares world projection
surface("f2",-1.8,-1.89,upper);
surface("f2",1.5,-2.15,upper);
const attic="villa_greige_oak_with_attic_bath";
const atticMap=surface("f3",1.5,-2.15,attic); // oak aisle on the same east slab
assert.equal(surface("f3",2.63,-2.24,attic),atticMap); // tub on the same original slab
assert.equal(surface("f3",3.26,-1.44,attic),atticMap); // bath vanity on tile
assert(atticMap.image.width<.32*a.image.width,"only a narrow crop of the upper atlas is added");
for(const [x,z] of [[2.63,-2.24],[3.255,-1.43],[1.88,-.89]])assert(isAtticBathFloor(x,z),[x,z]);
for(const [x,z] of [[1.50,-1.40],[1.75,-1.42],[2.60,-.82],[1.78,-.846],[3.49,-1.28]])assert(!isAtticBathFloor(x,z),[x,z]);
assert(ATTIC_BATH_FLOOR.border<.025);
surface("f3",.88,-1.25,upper); // tile seam around the existing aperture
for(const f of ["f2","f3"])assert.equal(down(f,.91,-1.97).length,0,`${f} keeps the physical lift hole`);
const terrace=down("f2",-2.05,1.37).find(o=>Math.abs(o.point.y-FLOOR_Y.f2)<1e-5);
assert(terrace?.object.material.map && terrace.object.material.map.name!==upper,"exterior terrace keeps its own tiles");
assert(villa.stats().drawCalls<=150);
villa.dispose();
console.log("Floor finishes OK: exact top-face UVs, one surface, unchanged slab heights and lift apertures, terrace kept separate.");
