import "./canvas-stub.mjs";
import * as T from "three";
import assert from "node:assert/strict";
import {buildVilla} from "../client/src/house/index.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
const wall=v.groups.part_2f_int;
assert(wall.getObjectByName("study_halfwall_cutaway"),"unrelated short screen retained");
const batches=v.group.children.filter(o=>o.userData.wallRanges);
for(const mode of ["show","f2","open"]){
  v.setView(mode);v.advanceView(performance.now()+450);v.group.updateMatrixWorld(true);
  for(const z of [-.18,.40,.96,1.53,2.3,2.70]) for(const h of [.085,.42,.85,2.42]){
    const ray=new T.Raycaster(new T.Vector3(1.24,FLOOR_Y.f2+h,z),new T.Vector3(1,0,0),0,.31);
    const hits=ray.intersectObjects([wall,...batches],true).filter(hit=>{
      for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
      return true;
    });
    assert.equal(hits.length,0,`retired bedroom partition still hits in ${mode}, ${z}/${h}`);
  }
}
console.log("2F bedroom passage is permanently open; short study screen retained.");
v.dispose();
