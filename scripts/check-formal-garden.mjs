import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {FORMAL_COLOURS as C,FENCE_BORDERS,WALK_BORDERS,addFenceBorders,gardenRibbons} from "../client/src/house/formalGarden.ts";
import {PaintBatch,buildMalibuNeighborhood} from "../client/src/house/malibu.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const mats=[],beds=gardenRibbons(mats);
const exterior=new PaintBatch();addFenceBorders(exterior);
const outside=exterior.mesh("review_fence",true);
assert(outside.geometry.index.count/3<4650,"fence beds are cheaper than the discarded pink blobs");
const check=(mesh,list,y)=>{
  const p=mesh.geometry.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    assert(p.getY(i)>=y-.0001 && p.getY(i)<.51,"no floating crests or tall obstructions");
    assert(list.some(([cx,cz,l,w,alongZ])=>Math.abs(x-cx)<(alongZ?w:l)/2+.027&&Math.abs(z-cz)<(alongZ?l:w)/2+.027),"all plants stay on the edged borders");
    assert(x<-.40 || x>1.5 || z<3.055,"full-width walk retained");
    assert(!(x>3.68&&x<4.50&&z>-3.0&&z<3.07),"east wall stays clear");
    assert(!(x>2.4&&x<3.7&&z>3.05&&z<3.6),"southeast corner stays clear");
    assert(!(x>1.35&&x<2.2&&z>5.30&&z<5.8),"tea-table spur clear");
    assert(!(x>2.45&&x<4.81&&z>8.76&&z<10.14),"car apron clear");
    assert(Math.hypot(x+3.35,z-5.55)>1.02,"fountain clear");
  }
};
for(const m of beds.children){check(m,WALK_BORDERS,.025);assert(!m.castShadow&&m.geometry.attributes.uv);}
check(outside,FENCE_BORDERS,.016);
const used=new Set(mats.map(m=>m.color.getHex()));
for(const colour of [C.limestone,C.ivory,C.rose,C.violet,C.leaf])assert(used.has(colour),"garden palette");
const garden=buildCourtyardDecor(createMaterials(2),true).groups.furn_courtyard;
assert(garden.getObjectByName("formal_courtyard_borders"),"inside yard renders new beds");
const [earth]=buildMalibuNeighborhood().children;
const ray=(x,z,m)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(m,true);
for(const [x,z] of FENCE_BORDERS)assert(ray(x,z,earth).some(i=>i.point.y>.057),"real fence bed reaches terrain batch");
for(const [x,z] of [[6.57,.24],[6.65,-1.91],[-3.50,11.9],[2.79,12.36],[-2.38,15.72]]){
  assert(!ray(x,z,earth).some(i=>i.point.y>.095),"old magenta clumps no longer scattered here");
}
console.log("Formal garden: compact soft borders, unobstructed entrance, terrace, prior cleared wall, car and cascade.");
