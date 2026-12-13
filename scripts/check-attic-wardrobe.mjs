import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y,LAYOUT,ROUND_WINDOWS} from "../client/src/house/villaConfig.ts";
import {buildVilla} from "../client/src/house/index.ts";

const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_3f;
g.updateMatrixWorld(true);
const get=name=>{const item=g.getObjectByName(name);assert(item,name);return item};
const bounds=name=>new T.Box3().setFromObject(get(name),true);
const id="attic_pink_bed_wardrobe",wardrobe=get(id),b=bounds(id);
const item=FURNITURE_CATALOG.find(o=>o.id===id),f=item.footprint;
assert(Math.abs(b.min.y-FLOOR_Y.f3)<1e-5&&b.max.y<=FLOOR_Y.f3+.771);
assert(b.min.x>=f.x0-.0001&&b.max.x<=f.x1+.0001&&b.min.z>=f.z0-.0001&&b.max.z<=f.z1+.0001);
assert(b.min.x>ROUND_WINDOWS[0].center+ROUND_WINDOWS[0].r+.45);
for(const name of ["collection_bed_grok","collection_cabinet_nightstand_b2","attic_bubble_tub","attic_bath_privacy_screen"]){
 assert(!bounds(name).intersectsBox(b),name);
}
const scope=FURNITURE_CATALOG.find(o=>o.id==="attic_telescope");
assert(scope.footprint.x1+.47<=b.min.x+1e-4);
const counts={doors:0,carved:0,pulls:0,legs:0};
wardrobe.traverse(o=>{
 if(o.isMesh){
  for(const [key,name] of [["doors","door"],["carved","carved_panel"],["pulls","champagne_pull"],["legs","short_leg"]]){
   if(o.name==="french_wardrobe_"+name)counts[key]++;
  }
  const p=o.geometry.getAttribute("position"),v=new T.Vector3();
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
   const slope=(LAYOUT.ridgeY-LAYOUT.eaveY)/(LAYOUT.gable3f.x1-LAYOUT.ridgeX);
   assert(v.y<=LAYOUT.eaveY+(LAYOUT.gable3f.x1-v.x)*slope-.07,"wardrobe stays beneath sloping roof");
  }
 }
});
assert.deepEqual(counts,{doors:2,carved:2,pulls:2,legs:4});
const hit=(f,x,z)=>Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.z0-z,0,z-f.z1))<.24;
const trail=[[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,.61],[1.88,.92],
 [2.12,1.08],[2.17,1.13],[2.31,1.31],[2.18,1.96],[2.02,2.12],[1.875,2.12]];
for(let j=1;j<trail.length;j++)for(let k=0;k<=50;k++){
 const t=k/50,a=trail[j-1],b=trail[j],x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
 for(const item of FURNITURE_CATALOG.filter(o=>o.floor===3&&o.blocking))
  assert(!hit(item.footprint,x,z),item.id+" blocks .48H lift-to-window path");
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla(),stats=villa.stats();villa.dispose();
assert(stats.drawCalls<=150&&stats.triangles<=300000,JSON.stringify(stats));
console.log("3F wardrobe: grounded, sane roof and window clearances, access preserved from lift.",stats);
