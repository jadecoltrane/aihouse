import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildCourtyard } from "../client/src/house/courtyard.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { LAYOUT } from "../client/src/house/villaConfig.ts";

const mats=createMaterials(1), {courtyard}=buildCourtyard(mats,true), f=LAYOUT.fence;
courtyard.updateMatrixWorld(true);
const fence=courtyard.getObjectByName("parterre_fence");
assert(fence?.getObjectByName("ivory_scrollwork"));
let count=0;
fence.traverse(o=>{
  if(!o.isMesh)return;
  const pos=o.geometry.getAttribute("position");
  count+=(o.geometry.index?.count??pos.count)/3;
  for(let i=0;i<pos.count;i++){
    const {x,y,z}=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
    assert(y>=-1e-6 && y<=1.01);
    assert(Math.min(Math.abs(f.x0-x),Math.abs(f.x1-x),Math.abs(f.z0-z),Math.abs(f.z1-z))<.11);
    if(z>f.z1-.12)assert(x<=-.13999||x>=1.23999,"no fixed piece in original gate opening");
  }
});
assert(count<7000);
const ray=(o,x,y)=>new T.Raycaster(new T.Vector3(x,y,f.z1+.16),new T.Vector3(0,0,-1),0,.32).intersectObject(o,true);
for(const x of [.25,.85])assert(ray(courtyard,x,.38).length,"original two leaves");
for(const y of [.15,.39,.65,.82])assert.equal(ray(courtyard,.55,y).length,0,"clear centre seam");
assert(ray(fence,-.6,.20).length&&ray(fence,-.6,.68).length,"base and handrail");
let open=0;
for(let i=0;i<100;i++)if(!ray(fence,-2.9+i*.026,.487).length)open++;
assert(open>=70,"open grille rather than a solid wall");
console.log("Fence geometry:",count,"triangles,",open,"% open along the sample line; original gate clearance.");
