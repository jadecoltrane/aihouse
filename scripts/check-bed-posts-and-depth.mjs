import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";
import {buildVilla} from "../client/src/house/index.ts";
const p=createCollection([],[]);
const bed=collectionBed(p,0,0,0,"gpt",true);
bed.updateMatrixWorld(true);
const bounds=o=>new T.Box3().setFromObject(o,true);
const foot=bed.getObjectByName("bed_foot_gpt");
const head=bed.getObjectByName("bed_head_gpt");
assert(foot&&head);
assert(bounds(foot).max.y<=.405,"yellow bed has no tall foot posts");
assert(bounds(head).max.y<=.635,"head posts align with the curved rail");
const sleep=bounds(bed.getObjectByName("collection_sleep_surface"));
assert(Math.abs(sleep.max.y-.360)<1e-6,"sleep height unchanged");
for(const mobile of [false,true]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 let walls=0;
 v.group.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  const mats=Array.isArray(o.material)?o.material:[o.material];
  for(const m of mats){
    if(m.vertexColors&&m.roughness===.82&&m.polygonOffset&&m.polygonOffsetFactor===1&&m.polygonOffsetUnits===1)walls++;
    if(m.transparent){assert(!o.castShadow,"transparent geometry never casts shadows");}
  }
 });
 assert(walls>0,"wall depth offset survives batching");
 v.dispose();
}
console.log("Low yellow bed posts, preserved sleep surface and wall depth offset.");
