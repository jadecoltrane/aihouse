import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";

const m=createMaterials();
const full=buildShell(m), plain=buildShell(m,{facadeTrim:false});
for(const [g,name] of [
 ["slab_2f","facade_front_east_belt"], ["slab_2f","west_limestone_belt"],
 ["wall_2f_n","upper_cornice_north"], ["wall_2f_s","upper_cornice_front"],
 ["wall_2f_e","upper_cornice_east"],
]) {
  assert(full[g].getObjectByName(name), "dressed scene missing " + name);
  assert(!plain[g].getObjectByName(name), "structural scene acquired " + name);
}
const spans=(g)=>g.children.filter(x=>x.isMesh && x.material===m.wall)
  .map(x=>[x.position.toArray(),x.geometry.attributes.position.count]);
for(const name of ["wall_2f_n","wall_2f_s","wall_2f_e","wall_3f_n_gable","roof_tea"])
  assert.deepEqual(spans(plain[name]),spans(full[name]),"shell unchanged: "+name);

function wallMaterials(v) {
  const mats=new Set();
  v.group.traverse(o=>{
    if(o.isMesh && o.material.userData?.interiorWallFinish) mats.add(o.material);
  });
  assert(mats.size,"interior wall material survives batching");
  return mats;
}
const normal=buildVilla({manualViewAnimation:true});
for(const mat of wallMaterials(normal)) assert.equal(mat.map.name,"villa_indoor_wallpaper");
normal.dispose();
const bare=buildVilla({architecturePreview:true,mobile:true,manualViewAnimation:true});
for(const mat of wallMaterials(bare)) assert.equal(mat.map,null);
assert(bare.groups.roof_main && bare.groups.plinth_base);
bare.dispose();

const customMap=new T.DataTexture(new Uint8Array([230,215,221,255]),1,1);
customMap.name="test_custom_finish";
let released=0;
customMap.addEventListener("dispose",()=>released++);
const custom=buildVilla({wallCovering:{createTexture:()=>customMap},manualViewAnimation:true,mobile:true});
const apply=bindRoomBounce(custom.group);
const mats=wallMaterials(custom);
for(const mat of mats){
  assert.equal(mat.map,customMap);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  mat.onBeforeCompile(shader,{});
  assert(shader.uniforms.roomAwake,"custom finishes retain the room's lighting controls");
  apply([0,0,0,1],0);
  assert.equal(shader.uniforms.roomAwake.value,0);
}
custom.dispose();
assert.equal(released,1,"the imported wall finish is owned by this villa");
console.log("Paint, wallpaper, mouldings and shell layers remain independent in the normal builder.");
