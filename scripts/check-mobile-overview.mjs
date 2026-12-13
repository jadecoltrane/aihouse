import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildVilla} from "../client/src/house/index.ts";
import {bindIndoorLife} from "../client/src/house/indoorLife.ts";
import {OPENING_ACTOR_PLACEMENTS} from "../client/src/openingActorPlacement.ts";

const house=buildVilla({mobile:true,lowCostGlass:true,manualViewAnimation:true});
const life=bindIndoorLife(house.group);
assert(life.curtainBatches>0);
const residents=OPENING_ACTOR_PLACEMENTS.map(({id,floor})=>{
  const bytes=readFileSync(new URL("../assets/models/"+id+".glb",import.meta.url));
  const model=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const parts=model.meshes.flatMap(m=>m.primitives);
  const triangles=parts.reduce((sum,p)=>sum+model.accessors[p.indices].count/3,0);
  return {triangles,floor:house.groups["furn_"+floor[1]+"f"]};
});
const peak={triangles:0};
function sample(view,ms){
  house.advanceView(performance.now()+ms);
  let triangles=12; // sky box
  for(const actor of residents)if(view!=="coast"&&actor.floor.visible)triangles+=actor.triangles;
  house.group.traverseVisible(o=>{
    if(!o.isMesh || !o.material.visible)return;
    const g=o.geometry,n=g.index?.count??g.attributes.position.count;
    const count=Math.min(g.drawRange.count,n);
    assert(Number.isFinite(count)&&count%3===0);
    triangles+=count/3*(o.isInstancedMesh?o.count:1)*(o.castShadow?2:1);
    if(o.userData.mountRanges?.some(r=>r.distant)){
      for(let i=0;i<count;i++)assert(g.index.getX(i)<g.attributes.position.count);
      if(o.parent===house.groups.furn_1f && view==="f1"&&ms>250){
        for(const range of o.userData.mountRanges){
          if(!range.support)assert(count>=range.count,"full furniture restored on single floor");
        }
      }
    }
  });
  peak.triangles=Math.max(peak.triangles,triangles);
  assert(triangles<=300000,view+" "+ms+"ms: "+triangles);
}
house.setPhase("night");
life.update(1,false);
for(const view of ["show","f1","f2","f3","open","daily","coast","show"]){
  house.setView(view);
  sample(view,100);sample(view,500);
}
house.dispose();
console.log("Mobile overview, cuts and full floor detail OK. Conservative geometry peak",peak.triangles);
