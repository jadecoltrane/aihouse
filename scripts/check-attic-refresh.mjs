import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {ATTIC_ACCENTS} from "../client/src/house/atticDecor.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y,LAYOUT,ROUND_WINDOWS} from "../client/src/house/villaConfig.ts";

const {groups}=buildFurniture(createMaterials(2),{fullCollection:true});
const attic=groups.furn_3f;
attic.updateMatrixWorld(true);
const bbox=o=>new T.Box3().setFromObject(o,true);
const rim=ROUND_WINDOWS[0], star=attic.getObjectByName("attic_warm_star_chain");
assert(star.isInstancedMesh && star.count===18);
assert.equal(star.parent.userData.hideWithWall,"wall_3f_s_gable");
const matrix=new T.Matrix4();
for(let i=0;i<star.count;i++){
 star.getMatrixAt(i,matrix);
 const v=new T.Vector3().setFromMatrixPosition(matrix);
 assert(Math.hypot(v.x-rim.center,v.y+FLOOR_Y.f3-rim.y)>rim.r+.06);
 assert(v.z<2.79);
}
attic.traverse(o=>{
 assert(!o.isLight,"decor must not create extra light passes");
 if(o.name.startsWith("interior_rug_")) assert.fail("old scattered rug left in attic");
});
const obstacles=FURNITURE_CATALOG.filter(x=>x.floor===3&&x.blocking);
const hit=(r,x,z)=>{
 const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1);
 return Math.hypot(dx,dz)<.24;
};
const points=[[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,.61],[1.875,2.05]];
for(let j=0;j<points.length-1;j++)for(let i=0;i<=30;i++){
 const t=i/30,a=points[j],b=points[j+1],x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
 assert(!hit(LAYOUT.elevator,x,z)||j===0&&z>=-1.31,"walk must only touch the lift at landing");
 for(const o of obstacles)assert(!hit(o.footprint,x,z),o.id+" obstructs the .48H walking diameter");
}
for(const [key,o] of Object.entries({lift:ATTIC_ACCENTS.liftPlant,shelf:ATTIC_ACCENTS.bookPlant})){
 const b=bbox(attic.getObjectByName("attic_plant_"+key));
 assert(b.min.y>=FLOOR_Y.f3-.0001 && b.max.y<FLOOR_Y.f3+.53);
 assert(b.min.x>=.23 && b.max.x<=3.52);
 if(key==="lift") assert(b.min.z>LAYOUT.elevator.z1+.18 && b.max.x<.66);
}
for(const [who,x,rot] of [["gpt",.87,Math.PI/2],["grok",2.93,-Math.PI/2]]){
 const local=attic.getObjectByName("collection_bed_"+who);
 const baseline=collectionBed(createCollection([]),x,.6,rot,who,true);
 assert.deepEqual(local.position.toArray(),baseline.position.toArray());
 assert.equal(local.rotation.y,baseline.rotation.y);
 const meshes=o=>{const a=[];o.traverse(c=>{if(c.isMesh)a.push(c)});return a;};
 const first=meshes(local),second=meshes(baseline);assert.equal(first.length,second.length);
 for(let i=0;i<first.length;i++){
  assert.deepEqual(first[i].geometry.getAttribute("position").array,second[i].geometry.getAttribute("position").array);
 }
}
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla();
assert(villa.stats().drawCalls<=150);
villa.setView("f3");villa.setAzimuth(0);villa.advanceView(performance.now()+1000);
const liveStar=villa.group.getObjectByName("attic_stars_wall_mount");
assert(liveStar.visible,"north-facing view sees the intact south window stars");
villa.setAzimuth(180);villa.advanceView(performance.now()+1000);
assert(!liveStar.visible,"cut south wall must not leave floating stars");
villa.dispose();
console.log("Attic OK: keyed wall-cut star visibility, intact physical beds, 0 new light passes, plants clear of lift, radius .24H walk.");
