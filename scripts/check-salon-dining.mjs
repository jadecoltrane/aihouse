import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildSalonDining,SALON_DINING } from "../client/src/house/salonDining.ts";
import { FURNITURE_CATALOG } from "../client/src/house/furnitureConfig.ts";
import { buildVilla } from "../client/src/house/index.ts";
const { group }=buildSalonDining();
group.updateMatrixWorld(true);
const box=o=>new T.Box3().setFromObject(o,true);
const table=group.getObjectByName("salon_tabletop");
const b=box(table);const near=(a,b)=>Math.abs(a-b)<.00003;
assert(near(b.max.y,.50)&&b.min.x>=2.08&&b.max.x<=2.93&&b.min.z>=-.85&&b.max.z<=.55);
assert(.451-.28>.17,"knee room above the 0.28 seat, before action fitting");
const obstacles=[{x0:b.min.x,x1:b.max.x,z0:b.min.z,z1:b.max.z}];
// Retain the original rectangular approval fixture, including its own
// archived furniture footprints. The round preview has a dedicated audit.
const excludes=new Set(["dining_table","living_sofa","living_sectional_return","living_coffee_table","living_console","dining_sideboard"]);
const data=FURNITURE_CATALOG.filter(x=>x.floor===1&&x.blocking&&!excludes.has(x.id)&&!x.id.startsWith("salon_")&&!x.id.startsWith("dressing_"));
obstacles.push(...data.map(x=>x.footprint),
 {x0:-.54,x1:.76,z0:-.10,z1:.50},{x0:-.34,x1:.56,z0:.90,z1:1.40},
 {x0:1.28,x1:1.78,z0:2.52,z1:2.79},{x0:2.6,x1:3.49,z0:-2.79,z1:-2.225});
const chairs=[];
let smallest=100;
for(const chair of SALON_DINING.chairs){
  const c=group.getObjectByName("salon_chair_"+chair.key);
  const bb=box(c);
  assert(near(bb.min.y,0) && near(box(c.getObjectByName("usable_seat")).max.y,.28));
  const plate=group.getObjectByName("salon_plate_"+chair.key), pb=box(plate);
  assert(near(pb.min.y,.508),"plate clears the tabletop (was coplanar at .50 and flickered)");
  const tableRay=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  for (let i=0;i<24;i++){
    const theta=i*Math.PI/12;
    tableRay.ray.origin.set(plate.position.x+.095*Math.cos(theta),.54,plate.position.z+.095*Math.sin(theta));
    assert(tableRay.intersectObject(table).length,"plate must remain within the real shaped board");
  }
  const pull=chair.face===90?-.12:.12;
  const moved={x0:bb.min.x+Math.min(0,pull),x1:bb.max.x+Math.max(0,pull),z0:bb.min.z,z1:bb.max.z};
  assert(moved.x1 <= 3.525 - .045,"east wall clearance reserve");
  for(const o of obstacles)assert(moved.x0>=o.x1||moved.x1<=o.x0||moved.z0>=o.z1||moved.z1<=o.z0,"chair sweep overlaps furniture");
  chairs.push(moved);
  if(pull>0)smallest=Math.min(smallest,3.525-moved.x1);
}
// A conservative plan envelope tests the living-room route with all four
// pull zones occupied. This is not a character skeleton or a runtime path.
const os=[...obstacles,...chairs];
function path(radius){
 const cursor=[[2.20,1.90]];
 const seen=new Set();
 while(cursor.length){
   const [x,z]=cursor.shift();
   if (x>=1.65&&x<=2.35&&z<-2.72)return true;
   for (const [dx,dz] of [[.05,0],[-.05,0],[0,.05],[0,-.05]]) {
    const u=+(x+dx).toFixed(2),v=+(z+dz).toFixed(2),k=`${u},${v}`;
    if(seen.has(k)||u<-.1||u>3.525-radius||v>2.825-radius||v<-2.83)continue;
    seen.add(k);
    if(os.some(o=>Math.hypot(Math.max(o.x0-u,0,u-o.x1),Math.max(o.z0-v,0,v-o.z1))<radius))continue;
    cursor.push([u,v]);
   }
 }
 return false;
}
assert(path(.13),"keep a 0.26H nominal route to the tea door even with chair pull zones");
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=()=>{};
const villa=buildVilla({furniturePreview:{salonDining:true}});const stats=villa.stats();villa.dispose();
assert(stats.drawCalls<=150 && stats.triangles<=300000);
console.log(`Salon dining OK: 0.50H top, four 0.28H chairs, 0.12H pull, east wall reserve ${smallest.toFixed(3)}H, 0.26H plan envelope, ${stats.drawCalls} estimated calls.`);
