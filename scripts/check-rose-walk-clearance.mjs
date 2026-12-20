import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch,malibuShore,buildMalibuNeighborhood} from "../client/src/house/malibu.ts";
import {coastalGroundHeight} from "../client/src/house/coastalLife.ts";
import {addMalibuPeninsula} from "../client/src/house/malibuPeninsula.ts";
import {addRoseApproachPaving,ROSE_PATH_FLOWERS,ROSE_DUNE_NOOK} from "../client/src/house/malibuRoseWalk.ts";
import {ISLAND_GRASS} from "../client/src/house/islandGrass.ts";
import {ISLAND_SAND,ISLAND_SAND_WET} from "../client/src/house/islandSand.ts";
import {bayPlazaPoint} from "../client/src/house/bayWheelPlaza.ts";
import {ROSE_WALK_STATIONS,nearRoseApproach} from "../client/src/house/gardenPaving.ts";

const ground=(x,z)=>coastalGroundHeight(x,z,malibuShore);
const walkway=new PaintBatch(),sand=new PaintBatch();
addRoseApproachPaving(walkway,ground);
addMalibuPeninsula(sand,malibuShore);
const reference=walkway.mesh("path-only",true),terrain=sand.mesh("peninsula-only",true);
const full=buildMalibuNeighborhood().getObjectByName("malibu_coastal_static_batch");
const ray=new T.Raycaster(), down=new T.Vector3(0,-1,0);
const height=(mesh,x,z)=>{
  ray.set(new T.Vector3(x,.56,z),down);
  return ray.intersectObject(mesh,false)[0]?.point.y;
};
const sample=(x,z,scene=full)=>{
  const pavement=height(reference,x,z), top=height(scene,x,z);
  assert(pavement!==undefined && top!==undefined,`the path has no dropped paving at ${x}, ${z}`);
  assert(Math.abs(top-pavement)<1e-4,`nothing crosses the pavers at ${x}, ${z}: ${top} vs ${pavement}`);
  const sandY=height(terrain,x,z);
  if(sandY!==undefined) assert(pavement-sandY>.017,"keep actual beach geometry below pavers");
};
// This point had a sand-coloured scatter mesh 18 mm above the pavement.
assert(nearRoseApproach(.34,-13.74));
sample(.34,-13.74);
// Negative control: bake a misplaced stone into the same batch as the paving,
// exactly as happens in the assembled scene. A pure paving reference must reject it.
const blocked=new PaintBatch();
addRoseApproachPaving(blocked,ground);
blocked.box(.34,.085,-13.74,.095,.080,.095,0xd6ccb6);
assert.throws(()=>sample(.34,-13.74,blocked.mesh("paving-with-misplaced-stone",true)),/nothing crosses the pavers/);

assert(!nearRoseApproach(-2,-13.74),"unrelated beach remains available for decoration");
for(let i=1;i<ROSE_WALK_STATIONS.length;i++){
  const [x,z,w,s]=ROSE_WALK_STATIONS[i-1], [u,v,q,t]=ROSE_WALK_STATIONS[i];
  for(const along of [.035,.24,.49,.73,.96]) for(const across of [-.78,-.42,0,.42,.78]){
    sample(x+(u-x)*along+across*(w+(q-w)*along),
      z+(v-z)*along+across*(s+(t-s)*along));
  }
}
console.log("The real beach and its small ground details stay below or outside the existing walkway.");

// Assert the visible top triangle, not just a nominal terrain palette: the
// overlapping island must not show a second strip of sand across the lawn.
const groundTint=(x,z)=>{
  ray.set(new T.Vector3(x,.56,z),down);
  const hit=ray.intersectObject(full,false)[0];
  assert(hit?.face && hit.barycoord,`missing coastal ground at ${x}, ${z}`);
  const colors=full.geometry.getAttribute("color");
  const {a,b,c}=hit.face,{x:u,y:v,z:w}=hit.barycoord;
  const tint=new T.Color(...["getX","getY","getZ"].map(name=>colors[name](a)*u+colors[name](b)*v+colors[name](c)*w));
  return {tint,y:hit.point.y};
};
const lawn=new T.Color(ISLAND_GRASS);
for(const [x,z] of [[-1,-17],[4,-18],[7,-18],[4.1,-19.6],[3,-22]]){
  const {tint,y}=groundTint(x,z);
  assert(Math.hypot(tint.r-lawn.r,tint.g-lawn.g,tint.b-lawn.b)<.025,`no inland sand or stray clump at ${x}, ${z}`);
  assert(y<.05,`keep the open lawn free of protruding detail at ${x}, ${z}`);
}
const bank=groundTint(-2.9,-22).tint;
assert(bank.r>bank.g && bank.g>bank.b,"retain sand at the real water's edge");
console.log("The lookout lawn stays green across the two terrain batches; the actual shoreline stays sandy.");

// One sand everywhere (Jade 2026-12-20): beach colours sampled on the
// main shore, the peninsula and the bay-wheel skirt must all lie on the
// shared dry→wet segment — no yellower or whiter patch, and the wet
// end is only reached as a smooth waterline gradient.
{
  const dry=new T.Color(ISLAND_SAND),wet=new T.Color(ISLAND_SAND_WET);
  const seg={r:wet.r-dry.r,g:wet.g-dry.g,b:wet.b-dry.b};
  const len2=seg.r*seg.r+seg.g*seg.g+seg.b*seg.b;
  const pts=[];
  for(const a of [.4,1.1,2.2,3.6]){const r=malibuShore(a)*.965;pts.push([r*Math.cos(a),r*Math.sin(a)]);}
  pts.push([-2.9,-22],[-3.4,-18]); // peninsula bank and west edge
  const skirt=bayPlazaPoint(5.4,0,0);pts.push([skirt[0],skirt[2]]);
  for(const [x,z] of pts){
    const {tint}=groundTint(x,z);
    const d={r:tint.r-dry.r,g:tint.g-dry.g,b:tint.b-dry.b};
    const t=T.MathUtils.clamp((d.r*seg.r+d.g*seg.g+d.b*seg.b)/len2,0,1);
    const near=dry.clone().lerp(wet,t);
    const off=Math.hypot(tint.r-near.r,tint.g-near.g,tint.b-near.b);
    assert(off<.04,`beach colour at ${x.toFixed(1)},${z.toFixed(1)} stays on the shared sand gradient (off by ${off.toFixed(3)})`);
    assert(tint.r>tint.g&&tint.g>tint.b,"sampled beach keeps the warm sand hue");
  }
  console.log("Main shore, peninsula and bay-wheel skirt share one sand colour.");
}

for(const [i,[x,z]] of ROSE_PATH_FLOWERS.entries()){
  assert(!nearRoseApproach(x,z,.49),"flower beds leave the full paver edge clear");
  const {tint,y}=groundTint(x-(i===0?.034:0),z);
  assert(y>.2 && y<.55 && tint.r>tint.g,"both original planting pockets still have low flowers");
}

const nook=ROSE_DUNE_NOOK;
assert(!nearRoseApproach(nook.x,nook.z,nook.r),"dune planting envelope stays outside the approach");
const stone=groundTint(nook.x-.24,nook.z+.19);
assert(stone.y>.12 && stone.y<.22 && stone.tint.r>stone.tint.g,"stone stays low on the existing grass shelf");
