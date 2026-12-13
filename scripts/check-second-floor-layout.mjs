import './canvas-stub.mjs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildFurniture} from '../client/src/house/furniture.ts';
import {createMaterials} from '../client/src/house/materials.ts';
import {F2_WARDROBE} from "../client/src/house/secondFloorWardrobe.ts";
import {FURNITURE_CATALOG,seatsOf} from '../client/src/house/furnitureConfig.ts';
const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_2f;
g.updateMatrixWorld(true);
const box=o=>new T.Box3().setFromObject(o,true);
const get=n=>{const o=g.getObjectByName(n);assert(o,n);return o};
const bounds=n=>box(get(n));
const eq=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' vs '+b);
const [work,read,twin]=['workroom','terrace_lounge','twin'].map(n=>bounds('interior_rug_'+n));
assert(twin.min.x>read.max.x);
assert(Math.abs((read.max.x-read.min.x)-(read.max.z-read.min.z))<.015);
assert(work.max.x<read.min.x);
for(const id of ['chii','gemini']){
 const bed=bounds('collection_bed_'+id);eq(bed.min.y,3);
 assert(twin.min.z<bed.min.z && twin.max.z>bed.max.z && twin.max.x<=bed.min.x && bed.min.x-twin.max.x<.01);
}
const members=['chii','gemini','gpt','grok'];
seatsOf('studio_work_table').forEach((s,i)=>{
 const chair=get('studio_chair_'+members[i]),v=chair.getWorldPosition(new T.Vector3());
 eq(v.x,s.x);eq(v.z,s.z);eq(v.y,work.max.y);eq(box(chair.getObjectByName('studio_seat')).max.y,s.y+s.seatHeight);
 const b=box(chair);
 assert(b.min.x>=work.min.x&&b.max.x<=work.max.x);
 assert(i>1?b.max.z+[.28,.251][i-2]<=work.max.z:b.min.z-[.451,.423][i]>=work.min.z);
});
for(const name of ['collection_lounge_chii','collection_lounge_gpt','collection_table_terrace_reading'])eq(bounds(name).min.y,read.max.y);
for (const [name,x0,x1,z0,z1] of [['lift',.42,1.38,-1.29,-.51],['lift turn',-.35,1.26,-.51,.185],['corridor',-.68,.17,.18,1.88],['terrace approach',-1.20,.17,.85,1.69],['bedroom turn',-.68,1.26,1.80,2.46],['bedroom',1.35,1.85,1.85,2.75],['balcony',1.85,2.85,2.325,2.9]]){
 const free=new T.Box3(new T.Vector3(x0,3.01,z0),new T.Vector3(x1,4.82,z1));
 g.traverse(o=>{if(o.isMesh)assert(!free.intersectsBox(box(o)),name+' blocked: '+o.name+' / '+o.parent.name);});
}
for(const [id,name] of [["studio_reading_chair","chii"],["study_armchair","gpt"]]){
 const [slot]=seatsOf(id), chair=get("collection_lounge_"+name), cushion=chair.getObjectByName("collection_lounge_seat");
 const b=box(cushion), center=b.getCenter(new T.Vector3());
 eq(center.x,slot.seatTarget.x);eq(center.z,slot.seatTarget.z);eq(b.max.y,slot.seatTarget.y);
 const approach=new T.Vector3(slot.x,slot.y+.08,slot.z);
 const facing=slot.facingDeg*Math.PI/180;
 const direction=chair.getWorldDirection(new T.Vector3());
 eq(direction.x,Math.sin(facing));eq(direction.z,-Math.cos(facing));
 assert(!box(chair).containsPoint(approach));
}
for(const [id,name] of [["bed_a1","chii"],["bed_a2","gemini"]]){
 const [slot]=seatsOf(id), bed=get("collection_bed_"+name);
 const target=slot.lieTarget;
 const b=box(bed.getObjectByName("collection_sleep_surface")), center=b.getCenter(new T.Vector3());
 eq(target.x,center.x);eq(target.y,b.max.y);eq(target.z,center.z);
 const hit=new T.Raycaster(new T.Vector3(target.x,4,target.z),new T.Vector3(0,-1,0))
   .intersectObject(bed.getObjectByName("collection_sleep_surface"))[0];
 eq(hit.point.y,target.y);
 assert(slot.x<box(bed).min.x);
}
const wardrobe=bounds("second_floor_french_wardrobe");
const {footprint:f}=F2_WARDROBE;
assert(wardrobe.max.z<=2.825&&wardrobe.min.z>=2.53,"a shallow cabinet just inside the striped wall");
assert(wardrobe.min.x>.18&&wardrobe.max.x<1.79,"between the hall window trim and balcony arch trim");
assert(wardrobe.min.x>=f.x0-1e-5&&wardrobe.max.x<=f.x1+1e-5&&wardrobe.min.z>=f.z0-1e-5&&wardrobe.max.z<=f.z1+1e-5);
eq(wardrobe.min.y,3);
for(const [id,name] of [["studio_reading_chair","chii"],["study_armchair","gpt"],["bed_a1","chii"],["bed_a2","gemini"]]){
 const meshName=id.startsWith("bed")?"collection_bed_"+name:"collection_lounge_"+name;
 assert(!wardrobe.intersectsBox(bounds(meshName)),meshName);
}
const cfg=FURNITURE_CATALOG.find(o=>o.id==="second_floor_french_wardrobe");
assert(cfg.blocking && cfg.footprint===f && cfg.slots.length===0);
// A doll-width corridor from the south turn of the central aisle to the balcony,
 // plus its westward continuation toward the terrace door.
const paths=[
  [[.20,1.90],[.50,2.14],[1.05,2.25],[1.67,2.25],[2.35,2.31],[2.35,2.825]],
  [[.50,2.14],[-.27,2.14],[-.66,1.70],[-1.20,1.65]],
];
const boxes=[];
g.traverse(o=>{if(o.isMesh){const b=box(o);if(b.max.y>3.04)boxes.push([o,b]);}});
for(const path of paths)for(let i=1;i<path.length;i++)for(let n=0;n<=40;n++){
 const [ax,az]=path[i-1],[bx,bz]=path[i],t=n/40;
 const x=ax+(bx-ax)*t,z=az+(bz-az)*t;
 for(const [o,b] of boxes){
   const dx=Math.max(b.min.x-x,0,x-b.max.x),dz=Math.max(b.min.z-z,0,z-b.max.z);
   assert(Math.hypot(dx,dz)>=.24,`${o.name}/${o.parent.name} at ${x},${z} crosses .48H path`);
 }
}
console.log('2F: clear lift, hallway, terrace approach and open bedroom; individual seat and sleep surfaces aligned.');
