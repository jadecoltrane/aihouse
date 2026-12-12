import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildRoof} from "../client/src/house/roof.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const m=createMaterials(2);
const roof=buildRoof(m);
for(const g of Object.values(roof))g.updateWorldMatrix(true,true);
const v=(...coords)=>new T.Vector3(...coords);
const ray=(g,p,d,far=8)=>new T.Raycaster(p,d,0,far).intersectObject(g,true)
  .filter(h=>!h.object.isInstancedMesh);
const front=roof.roof_main_w.getObjectByName("lucarne_west");
const west=(z,y)=>ray(front,v(0,y,z),v(1,0,0),.54);
for(const z of [-2.21,-1.74])for(const y of [6.849,7.106]){
  const hits=west(z,y);
  assert.equal(hits.length,1,"no masonry or duplicate pane across the opening");
  assert.equal(hits[0].object.material,m.glass);
}
assert(west(-1.975,7.10).some(h=>!h.object.material.transparent));
assert(west(-1.975,7.54).some(h=>h.object.name==="lucarne_gable"));
for(let i=0;i<=64;i++)for(let j=0;j<=64;j++){
  const z=-2.647+1.344*i/64;
  const y=6.496+(7.637-.45*Math.abs(z+1.975)/.675-6.496)*j/64;
  assert(ray(roof.roof_main,v(-.1,y,z),v(1,0,0),.683).length,"sealed dormer and foot");
}
for(const [g,x0,x1,z0,z1] of [
  [roof.roof_main,.36,1.60,-2.73,-1.2],
  [roof.roof_west_low,-1.60,-.01,-1.11,.31],
  [roof.roof_orangerie,-1.217,.074,.587,2.918],
]){
  for(let i=0;i<=64;i++)for(let j=0;j<=64;j++){
    const x=x0+i*(x1-x0)/64,z=z0+j*(z1-z0)/64;
    assert(ray(g,v(x,10,z),v(0,-1,0)).length,g.name+" roof gap at "+x+","+z);
  }
}
const pane=roof.roof_west_low_s.getObjectByName("west_rooflight_pane");
const flat=roof.roof_orangerie.getObjectByName("orangery_pane");
for(const sheet of [pane,flat]){
  assert.equal(sheet.material,m.glass);
  assert(!sheet.castShadow&&!sheet.material.depthWrite);
}
assert(new T.Box3().setFromObject(pane,true).max.x<-.114,"glazing stays clear of west eave");
console.log("Roof openings: French lights, closed dormer foot, both roof-light seams and eave clearance OK");
