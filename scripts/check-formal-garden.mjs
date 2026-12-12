import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {COLOURS as C,GATE_CLUSTERS,COURTYARD_CLUSTERS,addFenceBorders,gardenClusters} from "../client/src/house/formalGarden.ts";
import {PaintBatch,buildMalibuNeighborhood} from "../client/src/house/malibu.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {createMaterials} from "../client/src/house/materials.ts";
const mats=[],beds=gardenClusters(mats);
const exterior=new PaintBatch();addFenceBorders(exterior);
const outside=exterior.mesh("review_fence",true);
assert(outside.geometry.index.count/3<800,"fence beds are cheaper than the discarded pink blobs");
const check=(mesh,list,y)=>{
  const p=mesh.geometry.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    assert(p.getY(i)>=y-.0001 && p.getY(i)<.56,"no floating crests or tall obstructions");
    assert(list.some(([cx,cz,r])=>Math.hypot(x-cx,z-cz)<1.08*r),"plants stay in loose local clusters, not long borders");
    assert(x<-.40 || x>1.5 || z<3.055,"full-width walk retained");
    assert(!(x>3.68&&x<4.50&&z>-3.0&&z<3.07),"east wall stays clear");
    assert(!(x>2.4&&x<3.7&&z>3.05&&z<3.6),"southeast corner stays clear");
    assert(!(x>1.35&&x<2.2&&z>5.30&&z<5.8),"tea-table spur clear");
    assert(!(x>2.2&&x<4.50&&z>4.7&&z<6.4),"tea-table platform clear");
    if(list===COURTYARD_CLUSTERS)assert(x>-6.41&&x<5.31&&z>-6.81&&z<7.11,"plants inside fence");
    else assert(z>7.18,"outside gate posts");
    assert(!(x>2.45&&x<4.81&&z>8.76&&z<10.14),"car apron clear");
    assert(Math.hypot(x+3.35,z-5.55)>1.02,"fountain clear");
  }
};
for(const m of beds.children){check(m,COURTYARD_CLUSTERS,.025);assert(!m.castShadow&&m.geometry.attributes.uv);}
check(outside,GATE_CLUSTERS,.016);
const used=new Set(mats.map(m=>m.color.getHex()));
for(const colour of [C.ivory,C.rose,C.sage,C.leaf])assert(used.has(colour),"garden palette");
const garden=buildCourtyardDecor(createMaterials(2),true).groups.furn_courtyard;
assert(garden.getObjectByName("courtyard_planting_islands"),"inside yard renders new beds");
const [earth]=buildMalibuNeighborhood().children;
const ray=(x,z,m)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(m,true);
for(const [x,z] of GATE_CLUSTERS)assert(ray(x,z,earth).some(i=>i.point.y>.057),"real fence bed reaches terrain batch");
for(const [x,z] of [[6.57,.24],[6.65,-1.91],[-3.50,11.9],[2.79,12.36],[-2.38,15.72]]){
  assert(!ray(x,z,earth).some(i=>i.point.y>.095),"old magenta clumps no longer scattered here");
}
console.log("Estate garden: soft islands, unobstructed entrance, terrace, prior cleared wall, car and cascade.");
