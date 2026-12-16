import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch,malibuShore,buildMalibuNeighborhood} from "../client/src/house/malibu.ts";
import {coastalGroundHeight} from "../client/src/house/coastalLife.ts";
import {addMalibuPeninsula} from "../client/src/house/malibuPeninsula.ts";
import {addRoseWalk} from "../client/src/house/malibuRoseWalk.ts";
import {ROSE_WALK_STATIONS,nearRoseApproach} from "../client/src/house/gardenPaving.ts";

const walkway=new PaintBatch(),night=new PaintBatch(),sand=new PaintBatch();
addRoseWalk(walkway,night,(x,z)=>coastalGroundHeight(x,z,malibuShore));
addMalibuPeninsula(sand,malibuShore);
const reference=walkway.mesh("path-only",true),terrain=sand.mesh("peninsula-only",true);
const full=buildMalibuNeighborhood().getObjectByName("malibu_coastal_static_batch");
const ray=new T.Raycaster(), down=new T.Vector3(0,-1,0);
const height=(mesh,x,z)=>{
  ray.set(new T.Vector3(x,.56,z),down);
  return ray.intersectObject(mesh,false)[0]?.point.y;
};
const sample=(x,z)=>{
  const pavement=height(reference,x,z), top=height(full,x,z);
  assert(pavement!==undefined && top!==undefined,`the path has no dropped paving at ${x}, ${z}`);
  assert(Math.abs(top-pavement)<1e-4,`nothing crosses the pavers at ${x}, ${z}: ${top} vs ${pavement}`);
  const sandY=height(terrain,x,z);
  if(sandY!==undefined) assert(pavement-sandY>.017,"keep actual beach geometry below pavers");
};
// This point had a sand-coloured scatter mesh 18 mm above the pavement.
assert(nearRoseApproach(.34,-13.74));
sample(.34,-13.74);
assert(!nearRoseApproach(-2,-13.74),"unrelated beach remains available for decoration");
for(let i=1;i<ROSE_WALK_STATIONS.length;i++){
  const [x,z,w,s]=ROSE_WALK_STATIONS[i-1], [u,v,q,t]=ROSE_WALK_STATIONS[i];
  for(const along of [.035,.24,.49,.73,.96]) for(const across of [-.78,-.42,0,.42,.78]){
    sample(x+(u-x)*along+across*(w+(q-w)*along),
      z+(v-z)*along+across*(s+(t-s)*along));
  }
}
console.log("The real beach and its small ground details stay below or outside the existing walkway.");
