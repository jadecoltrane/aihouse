import "./canvas-stub.mjs";
import * as T from "three";
import assert from "node:assert/strict";
import {buildVilla} from "../client/src/house/index.ts";
import {DOOR_H,FLOOR_Y} from "../client/src/house/villaConfig.ts";
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
const wall=v.groups.part_2f_int;
const lintel=wall.getObjectByName("part_2f_int_cutdecor");
assert(lintel,"sealed door head has its own cut-away layer");
const y=FLOOR_Y.f2;
const ray=(height,z)=>new T.Raycaster(new T.Vector3(.97,y+height,z),new T.Vector3(1,0,0),.0,.51)
 .intersectObject(wall,true).filter(h=>{
  for(let n=h.object;n;n=n.parent)if(!n.visible)return false;
  return true;
 });
const finish=(mode)=>{
  v.setView(mode);v.advanceView(performance.now()+400);
  v.group.updateMatrixWorld(true);
};
finish("show");
assert(lintel.visible);
const b=new T.Box3().setFromObject(lintel,true);
assert(Math.abs(b.min.y-y-DOOR_H)<.00002,"full-height door opening remains intact");
assert.equal(ray(.45,2.3).length,0);
assert(ray(DOOR_H+.2,2.3).length>0);
finish("f2");
assert(!lintel.visible,"cutaway never lowers the door head into the opening");
for(const h of [.12,.42,.65,.85])for(const z of [1.96,2.29,2.64])assert.equal(ray(h,z).length,0);
assert(ray(.20,1.58).length>0,"adjacent solid wall stays visible");
finish("show");
assert(lintel.visible&&ray(DOOR_H+.2,2.3).length>0,"normal view restores the original lintel");
console.log("2F bedroom lintel: clear in cutaway, physically full-height in show.");
v.dispose();
