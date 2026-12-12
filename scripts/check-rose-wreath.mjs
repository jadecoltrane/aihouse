import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const m=createMaterials(2),south=buildShell(m).wall_2f_s;
south.updateMatrixWorld(true);
const sign=south.getObjectByName("porch_clock");assert(sign);
assert(!south.getObjectByName("rose_wreath"));
const world=sign.getWorldPosition(new THREE.Vector3());
assert(Math.abs(world.x-.55)<1e-9 && Math.abs(world.y-3.96)<1e-9 && world.z===2.9);
assert(sign.parent.userData.hideWhenCut,"keep the clock hidden when the front wall cuts away");
const bound=o=>new THREE.Box3().setFromObject(o,true);
const area=bound(sign);
assert(area.min.y>3.64&&area.max.y<4.28&&area.min.x>.23&&area.max.x<.87&&area.max.x-area.min.x<.625);
assert(area.min.z<2.975 && area.max.z<3.13,"backing engages wall, relief remains shallow");
assert(!south.getObjectByName("dessert_signboard"));
for (const [name,n] of [["clock_case",1],["clock_moulding",1],["clock_bezel",1],
                         ["clock_dial",1],["clock_hand",2],["clock_pivot",1]]) {
  assert.equal(sign.children.filter(o=>o.name===name).length,n,name);
}
assert.equal(sign.children.filter(o=>o.name==="clock_index").length,21,"Roman numerals + hour markers");
for (const o of sign.children) {
  const uv=o.geometry.getAttribute("uv");
  if (uv) for (let i=0;i<uv.count;i++) assert.equal(uv.getX(i)<-98,o.name==="clock_dial");
}
assert.equal(new THREE.Raycaster(new THREE.Vector3(world.x,world.y,3.35),
  new THREE.Vector3(0,0,-1)).intersectObject(sign,true)[0].object.name,"clock_pivot","pivot covers both hands");
let casters=0;sign.traverse(o=>{if(o.isLight||o.castShadow)casters++;});
assert.equal(casters,0);
const {courtyard}=buildCourtyard(m,true);
courtyard.updateMatrixWorld(true);
let canopy;
courtyard.traverse(o=>{if(o.material===m.porchCanopy)canopy=o;});
assert(canopy);
assert(area.min.y-bound(canopy).max.y>.70,"clear separation between sign and entrance awning");
const w=WINDOWS.find(w=>w.id==="w2f_s_hall");
assert(w && w.center-w.width/2-(-1.2)>.30,"leave at least .30H of solid corner pier");
const planter=south.getObjectByName("facade_hall_window_flower_box");
assert(planter);
const pb=bound(planter);
assert(Math.abs((pb.min.x+pb.max.x)/2-w.center)<.015,"flower box follows the moved arch");
assert(pb.max.x<area.min.x-.18,"clock and window remain visually distinct");
const masonry=[];
south.traverse(obj=>{if(obj.isMesh&&obj.material===m.wall)masonry.push(obj);});
const wallHit=(x)=>new THREE.Raycaster(new THREE.Vector3(x,w.sillY+.40,3.38),
  new THREE.Vector3(0,0,-1),0,.68).intersectObjects(masonry,false).length>0;
assert(!wallHit(w.center),"new arch is a real hole, not a trim stuck over the wall");
assert(wallHit(-1.055),"the old corner cut is now filled by masonry");
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});const stats=v.stats();
let dialBatch;
v.group.traverse(o=>{
  const uv=o.geometry?.getAttribute("uv");
  if(o.name==="wall_batch"&&uv&&Array.from({length:uv.count},(_,i)=>i).some(i=>uv.getX(i)<-98))dialBatch=o;
});
assert(dialBatch,"only the dial carries the wall-batch glow tag");
const shader={uniforms:{},vertexShader:"#include <uv_vertex>",fragmentShader:"#include <emissivemap_fragment>"};
dialBatch.material.onBeforeCompile(shader);
assert.match(shader.fragmentShader,/vec3\(1\.0, 0\.75, 0\.44\)/);
for(const [phase,value] of [["day",0],["dusk",0.19],["night",.68]]){
  v.setPhase(phase);assert.equal(shader.uniforms.clockGlow.value,value);
}
const activeDialVertices = () => {
  const {index,drawRange,attributes} = dialBatch.geometry;
  let total=0;
  if (dialBatch.visible) for (let i=0; i<Math.min(drawRange.count,index.count); i++)
    if (attributes.uv.getX(index.getX(i)) < -98) total++;
  return total;
};
for (const view of ["show","open","show"]) {
  v.setView(view);
  v.setAzimuth(180);
  v.advanceView(performance.now()+300);
  assert.equal(activeDialVertices(),view==="open" ? 0 : 40*3,"wall cut hides and restores the entire face");
}
v.dispose();
assert(stats.drawCalls<=150&&stats.triangles<=300000);
console.log("Clock OK: stepped housing, hands, luminous dial, clear awning and no extra draws.",stats);
