import './canvas-stub.mjs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildFurniture} from '../client/src/house/furniture.ts';
import {createMaterials} from '../client/src/house/materials.ts';
import {seatsOf} from '../client/src/house/furnitureConfig.ts';
const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_2f;
g.updateMatrixWorld(true);
const box=o=>new T.Box3().setFromObject(o,true);
const get=n=>{const o=g.getObjectByName(n);assert(o,n);return o};
const bounds=n=>box(get(n));
const eq=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' vs '+b);
const [work,read,twin]=['workroom','study','twin'].map(n=>bounds('interior_rug_'+n));
assert(work.max.z<read.min.z && twin.min.x>read.max.x);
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
for(const name of ['collection_lounge_chii','collection_lounge_gpt','collection_table_study'])eq(bounds(name).min.y,read.max.y);
for (const [name,x0,x1,z0,z1] of [['lift',.42,1.38,-1.29,-.51],['lift turn',-.35,1.26,-.51,.185],['corridor',-.68,.17,.18,1.88],['terrace approach',-1.20,.17,.85,1.69],['bedroom turn',-.68,1.26,1.80,2.65],['bedroom',1.35,1.85,1.85,2.75],['balcony',1.85,2.85,2.325,2.9]]){
 const free=new T.Box3(new T.Vector3(x0,3.01,z0),new T.Vector3(x1,4.82,z1));
 g.traverse(o=>{if(o.isMesh)assert(!free.intersectsBox(box(o)),name+' blocked: '+o.name+' / '+o.parent.name);});
}
console.log('2F: clear lift, hallway, terrace approach and both bedroom doors; seats, rugs and bed feet checked.');
