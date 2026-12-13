import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {ATTIC_BEDROOM} from "../client/src/house/atticBedroomLayout.ts";
import {FURNITURE_CATALOG,seatsOf} from "../client/src/house/furnitureConfig.ts";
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
const points=[[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,.61],[1.88,.92],
 [2.12,1.08],[2.17,1.13],[2.31,1.31],[2.18,1.96],[2.02,2.12],[1.875,2.12]];
for(let j=0;j<points.length-1;j++)for(let i=0;i<=30;i++){
 const t=i/30,a=points[j],b=points[j+1],x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
 assert(!hit(LAYOUT.elevator,x,z)||j===0&&z>=-1.31,"walk must only touch the lift at landing");
 for(const o of obstacles)assert(!hit(o.footprint,x,z),o.id+" obstructs the .48H walking diameter");
}
assert(!attic.getObjectByName("attic_plant_lift"));
for(const [who,x,rot] of [["gpt",.87,Math.PI/2],["grok",2.93,-Math.PI/2]]){
 const local=attic.getObjectByName("collection_bed_"+who);
 const baseline=collectionBed(createCollection([]),x,.6,rot,who,true);
 assert.deepEqual(local.position.toArray(),baseline.position.toArray());
 assert.equal(local.rotation.y,baseline.rotation.y);
 baseline.updateMatrixWorld(true);
 const baselineBox=bbox(baseline), changed=bbox(local);
 assert(changed.min.x>=baselineBox.min.x-.015 && changed.max.x<=baselineBox.max.x+.015);
 assert(changed.min.z>=baselineBox.min.z-.015 && changed.max.z<=baselineBox.max.z+.015);
 assert(changed.max.y<=FLOOR_Y.f3+.61001);
 assert(local.getObjectByName("attic_princess_carved_head") && local.getObjectByName("attic_princess_carved_foot"));
 const [sleep]=seatsOf(who==="gpt"?"bed_b1":"bed_b2");
 const surface=local.getObjectByName("collection_sleep_surface");
 const {x:xx,y,z}=sleep.lieTarget;
 const hit=new T.Raycaster(new T.Vector3(xx,y+.4,z),new T.Vector3(0,-1,0)).intersectObject(surface)[0];
 assert(hit&&Math.abs(hit.point.y-y)<1e-6 && sleep.bedHeight===.36);
 assert(!obstacles.filter(o=>!o.id.startsWith("bed_b")).some(o=>(sleep.x>o.footprint.x0 && sleep.x<o.footprint.x1 && sleep.z>o.footprint.z0 && sleep.z<o.footprint.z1)));
}
const rug=bbox(attic.getObjectByName("attic_single_pile_rug")), table=attic.getObjectByName("attic_cloud_tea_table");
const top=table.getObjectByName("attic_cloud_tabletop");
for(const item of [table,...ATTIC_BEDROOM.cushions.map((_,i)=>attic.getObjectByName("attic_floor_cushion_"+i))]){
 const b=bbox(item);
 assert(Math.abs(b.min.y-rug.max.y)<1e-5);
 assert(b.min.x>rug.min.x && b.max.x<rug.max.x && b.min.z>rug.min.z && b.max.z<rug.max.z);
}
for(const item of ["attic_cloud_tea","attic_cloud_cookies","attic_cloud_teapot"]){
 const o=table.getObjectByName(item), v=o.getWorldPosition(new T.Vector3());
 const ray=new T.Raycaster(new T.Vector3(v.x,v.y+.1,v.z),new T.Vector3(0,-1,0));
 assert(Math.abs(ray.intersectObject(top)[0].point.y-v.y)<1e-5,item+" rests on actual cloud top");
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
console.log("Attic OK: keyed wall-cut star visibility, restored beds on identical sleep roots, 0 new light passes, clear lift path, radius .24H walk.");
