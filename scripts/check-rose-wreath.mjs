import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const m=createMaterials(2),shell=buildShell(m),south=shell.wall_2f_s;
const front=shell.wall_1f_s, children=front.getObjectByName("wall_1f_s_cutdecor");
front.updateMatrixWorld(true);south.updateMatrixWorld(true);
const bound=o=>new THREE.Box3().setFromObject(o,true);
assert(!south.getObjectByName("porch_clock")&&!south.getObjectByName("rose_wreath"));
assert(!("porchCanopy" in m),"striped canopy material retired");
assert(children.userData.hideWhenCut,"pediment, jambs and leaves hide with the wall");
const pieces=name=>children.children.filter(o=>o.name==="entry_"+name);
for (const [name,n] of [["plinth",2],["shaft",2],["capital",2],["tympanum",1],["rake",3],
  ["surround",3],["leaf",2],["panel",2],["handle",2],["glazing",3],["fan",5]]) {
  assert.equal(pieces(name).length,n,name);
}
const near=(a,b)=>Math.abs(a-b)<1e-5;
const supports=["plinth","base","base_lip","foot","shaft","capital","abacus"];
for(const i of [0,1]){
  let y=.45;
  for(const name of supports){
    const bb=bound(pieces(name)[i]);
    assert(near(y,bb.min.y),name+" makes contact");
    assert(i===0?bb.max.x<.025:bb.min.x>1.075,"column does not obstruct doorway");
    y=bb.max.y;
  }
  assert(near(y,bound(pieces("architrave")[0]).min.y));
}
const panes=pieces("glazing");
for(const [x,y] of [[.31,1.58],[.79,1.58],[.45,2.48]]){
  const ray=new THREE.Raycaster(new THREE.Vector3(x,y,3.3),new THREE.Vector3(0,0,-1),0,.6);
  assert(ray.intersectObjects(panes).length,"real outer glass");
  assert(!ray.intersectObject(front,true).some(hit=>hit.object.material===m.wall),"opening clear");
}
const area=bound(pieces("rake")[1]);
const w=WINDOWS.find(w=>w.id==="w2f_s_hall");
assert(w && w.center-w.width/2-(-1.2)>.30,"leave at least .30H of solid corner pier");
const planter=south.getObjectByName("facade_hall_window_flower_box");
assert(planter);
const pb=bound(planter);
assert(Math.abs((pb.min.x+pb.max.x)/2-w.center)<.015,"flower box follows the moved arch");
assert(pb.min.y>area.max.y,"hall window box clears pitched return");
const masonry=[];
south.traverse(obj=>{if(obj.isMesh&&obj.material===m.wall)masonry.push(obj);});
const wallHit=(x)=>new THREE.Raycaster(new THREE.Vector3(x,w.sillY+.40,3.38),
  new THREE.Vector3(0,0,-1),0,.68).intersectObjects(masonry,false).length>0;
assert(!wallHit(w.center),"new arch is a real hole, not a trim stuck over the wall");
assert(wallHit(-1.055),"the old corner cut is now filled by masonry");
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});const stats=v.stats();
v.group.traverse(o=>{
  if(o.name!=="wall_batch")return;
  const uv=o.geometry.getAttribute("uv");
  if(uv)for(let i=0;i<uv.count;i++)assert(uv.getX(i)>-98,"no residual clock illumination");
});
v.dispose();
assert(stats.drawCalls<=150&&stats.triangles<=300000);
console.log("Portico: column-to-beam contact, glazed arch, unobstructed hall window, no clock.",stats);
