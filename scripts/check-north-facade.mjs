import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
const m=createMaterials(2,true);
const shell=buildShell(m);
const walls={n1w:"wall_1f_n_w",teaN:"wall_1f_tea_nw",n2:"wall_2f_n",gableN:"wall_3f_n_gable"};
const rear=WINDOWS.filter(w=>w.wall in walls);
assert.equal(rear.length,8);
for(const w of rear){
  const wall=shell[walls[w.wall]],z=w.wall==="teaN"?-5.15:-2.9;
  wall.updateMatrixWorld(true);
  const details=wall.getObjectByName("north_detail_"+w.wall);
  assert(details.parent.userData.hideWhenCut,"ornaments retract with cutaway");
  const panels=details.children.filter(o=>o.isMesh&&o.position.z===-.095&&o.geometry.parameters?.depth===.042);
  assert.equal(panels.length,w.wall==="gableN"?2:0,"only the isolated attic arch keeps shutters");
  if(w.wall==="teaN")assert(new T.Box3().setFromObject(details,true).min.z>z-.40,"no more garden awnings");
  const ray=(x,y)=>new T.Raycaster(new T.Vector3(x,y,z-.6),new T.Vector3(0,0,1),0,.72).intersectObject(wall,true);
  const spring=w.sillY+w.height-w.width/2;
  for(const side of [-1,1]){
    for(const [dx,y] of [[.21*w.width,w.sillY+.18],[.21*w.width,spring-.09],[.062,w.sillY+w.height-.083]]){
      const hits=ray(w.center+side*dx,y);
      assert(hits.length && hits.every(t=>t.object.material===m.glass),w.id+" clear glass at "+dx+"/"+y);
    }
    assert(ray(w.center+side*(w.width/2+.045),spring-.12).some(t=>t.object.material===m.wall),w.id+" side masonry");
  }
  assert(ray(w.center,spring-.105).some(t=>t.object.material!==m.glass),"fine center bar");
  assert(ray(w.center,w.sillY+w.height+.09).some(t=>t.object.material===m.wall),w.id+" intact header");
}
const n2=shell.wall_2f_n.getObjectByName("north_detail_n2");
const lamps=n2.children.filter(o=>o.material===m.lampWarm);
assert.equal(lamps.length,2);
assert(!lamps.some(o=>o.isLight));
const door=shell.wall_1f_tea_nw;
for (const x of [1.56,2.04]){
  const hits=new T.Raycaster(new T.Vector3(x,1.63,-5.8),new T.Vector3(0,0,1),0,.8).intersectObject(door,true);
  assert(hits.some(t=>t.object.material===m.glass)&&hits.every(t=>t.object.material!==m.wall),"garden door stays clear");
}
console.log("Rear facade: eight open arches, intact piers and headers, two phase lamps, garden door clear.");
