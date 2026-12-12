import "./canvas-stub.mjs";
import * as T from "three";
import assert from "node:assert/strict";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {WINDOWS,FLOOR_Y} from "../client/src/house/villaConfig.ts";

const m=createMaterials(2),shell=buildShell(m);
const targets=WINDOWS.filter(w=>w.wall==="e1"||w.wall==="e2");
assert.equal(targets.length,4);
for(const w of targets){
  const upper=w.wall==="e2";
  const g=shell[upper?"wall_2f_e":"wall_1f_e"];
  g.updateMatrixWorld(true);
  const casts=(z,y)=>new T.Raycaster(new T.Vector3(4.4,w.sillY+y,w.center+z),new T.Vector3(-1,0,0),0,1)
    .intersectObject(g,true).map(i=>i.object.material);
  assert(w.sillY+w.height+.09<(upper?FLOOR_Y.f3:FLOOR_Y.f2)-.12,"fits below slab");
  for(const sign of [-1,1]){
    const reveal=casts(sign*.536,.23);
    assert(reveal.includes(m.glass)&&!reveal.includes(m.wall),"widened aperture is open");
    const outside=casts(sign*(w.width/2+.20),.35);
    assert(!outside.includes(m.shutterPink)&&outside.includes(m.wall),"shutter removed; pier retained");
    assert(casts(sign*.18,.23).every(mat=>mat===m.glass),"centre view clear");
    assert(casts(sign*.5,w.height-.07).includes(m.wall),"arch shoulders retained");
  }
  assert(casts(0,.23).includes(m.windowTrim),"central French bar");
  assert(casts(.10,w.height-.10).includes(m.glass),"raised crown glazed");
}
const trellis=shell.wall_1f_tea.getObjectByName("east_tea_rose_trellis");
const b=new T.Box3().setFromObject(trellis,true);
assert(trellis.parent.userData.hideWhenCut && b.min.x>=3.674 && b.max.x<3.89 && b.min.z>-5.075 && b.max.z<-2.975);
console.log("Four east openings: glass, matching arches without shutters; tea trellis on solid wall.");
