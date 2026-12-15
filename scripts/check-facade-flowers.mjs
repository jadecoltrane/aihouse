import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {FOUNDATION_RUNS} from "../client/src/house/facadeFlowers.ts";
const m=createMaterials(2),shell=buildShell(m);
const walls={s2:"wall_2f_s",n2:"wall_2f_n",e2:"wall_2f_e",w2:"wall_2f_w"};
for(const w of WINDOWS.filter(w=>w.wall in walls)){
  const wall=shell[walls[w.wall]];
  wall.updateMatrixWorld(true);
  const box=wall.getObjectByName("facade_box_"+w.id);
  assert(box,"matching flower box "+w.id);
  const b=new T.Box3().setFromObject(box);
  assert(b.max.y<w.sillY-.015,"clear window opening "+w.id);
}
const garden=buildCourtyard(m,true).courtyard;
garden.updateMatrixWorld(true);
const beds=garden.getObjectByName("facade_foundation_flowers");
assert(beds);
for(const [i,run] of FOUNDATION_RUNS.entries()){
  const mesh=beds.getObjectByName("foundation_run_"+i);
  const bound=new T.Box3().setFromObject(mesh);
  assert(Math.abs(bound.min.y-.025)<.001);
  for(const [x,z] of run.slice(1,-1)){
    const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
    assert(ray.intersectObject(mesh,true).length,"soil connected at turn");
  }
}
assert(FOUNDATION_RUNS[0][0][0]>2.1,"front steps kept clear");
console.log("Uniform facade boxes, joined foundation corners and clear entrances.");
