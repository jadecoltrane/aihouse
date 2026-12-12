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
assert.deepEqual(rear.map(w=>w.id),["w1f_n_kitchen1","w2f_n_studio","w2f_n_study","w3f_n_gable"]);
const [kitchen,studio]=rear;
assert.equal(kitchen.center,studio.center);
assert.equal(kitchen.width,studio.width);
assert(kitchen.width>1.8 && kitchen.center-kitchen.width/2> -2.7,"keep stove cabinet clear");
for(const w of rear){
  const wall=shell[walls[w.wall]],z=-2.9;
  wall.updateMatrixWorld(true);
  const details=wall.getObjectByName("north_detail_"+w.wall);
  assert(details.parent.userData.hideWhenCut,"ornaments retract with cutaway");
  const panels=details.children.filter(o=>o.isMesh&&o.position.z===-.095&&o.geometry.parameters?.depth===.042);
  assert.equal(panels.length,0,"rear shutters removed");
  const ray=(x,y)=>new T.Raycaster(new T.Vector3(x,y,z-.6),new T.Vector3(0,0,1),0,.72).intersectObject(wall,true);
  const spring=w.sillY+w.height-w.width/2;
  for(const side of [-1,1]){
    for(const [dx,y] of [[.21*w.width,w.sillY+.18],[.21*w.width,spring-.09],[.062,w.sillY+w.height-.083]]){
      const hits=ray(w.center+side*dx,y);
      assert(hits.length && hits.every(t=>t.object.material===m.glass),w.id+" clear glass at "+dx+"/"+y);
    }
    if(w===kitchen||w===studio){
      const r=w.width/2-.03;
      assert(ray(w.center+side*r/2,spring+.12).some(t=>t.object.material!==m.glass),"French grid upright");
      assert(ray(w.center+side*r*.28,spring+r*.47).some(t=>t.object.material!==m.glass),"French grid rail");
      assert(ray(w.center+side*.11,spring+.12).every(t=>t.object.material===m.glass),"old pier removed");
    }
    assert(ray(w.center+side*(w.width/2+.045),spring-.12).some(t=>t.object.material===m.wall),w.id+" side masonry");
  }
  assert(ray(w.center,spring-.105).some(t=>t.object.material!==m.glass),"fine center bar");
  assert(ray(w.center,w.sillY+w.height+.09).some(t=>t.object.material===m.wall),w.id+" intact header");
}
const n2=shell.wall_2f_n.getObjectByName("north_detail_n2");
assert(n2.children.some(o=>o.position.x===.356&&o.position.z===-.089),"rose trellis remains");
const lamps=n2.children.filter(o=>o.material===m.lampWarm);
assert.equal(lamps.length,2);
assert(!lamps.some(o=>o.isLight));
const door=shell.wall_1f_tea_nw;
door.updateMatrixWorld(true);
assert(!door.getObjectByName("north_detail_teaN"));
for (const x of [.54,3.06])for(const y of [1.12,1.75,2.13]){
  const hits=new T.Raycaster(new T.Vector3(x,y,-5.8),new T.Vector3(0,0,1),0,.8).intersectObject(door,true);
  assert(hits.some(t=>t.object.material===m.wall)&&!hits.some(t=>t.object.material===m.glass),"solid former tea window");
}
let doorLights=0;
door.traverse(o=>{if(o.material===m.lampWarm)doorLights++});
assert.equal(doorLights,2,"paired tea lanterns retained");
for (const x of [1.56,2.04]){
  const hits=new T.Raycaster(new T.Vector3(x,1.63,-5.8),new T.Vector3(0,0,1),0,.8).intersectObject(door,true);
  assert(hits.some(t=>t.object.material===m.glass)&&hits.every(t=>t.object.material!==m.wall),"garden door stays clear");
}
console.log("Rear facade: four open arches, intact piers and headers, two lantern pairs and rose trellis, garden door clear.");
