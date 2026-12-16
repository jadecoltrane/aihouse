import type { PaintBatch } from "./malibu";
import { BOARDWALK, GARDEN_STONES } from "./gardenPaving";
import { MALIBU_VILLAGE_PIER } from "./malibuVillagePier";
import { SHOP_PLAZA } from "./malibuVillageShops";
export {GARDEN_STONES} from "./gardenPaving";

type Point=readonly [number,number,number];
type P=[number,number,number];

const distance=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[2]-a[2]);
const lerp=(a:Point,b:Point,t:number):P=>[
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t
];
const south:Point[]=[[-4.9,.049,10.79],[12.9,.049,10.79]];
const eastRaw:Point[]=[
  [14.7,.052,11.12],[17.3,.056,11.23],[18.05,.052,10.65],
  [18.55,.052,8.95],[18.45,.052,6.2],[17.85,.052,2.4],
  [17.75,.052,-1.2],[15.8,.052,-5.2],[12.6,.052,-8.3],
  [8.6,.052,-8.35],[7.15,.052,-8.95]
];
const north:Point[]=Array.from(BOARDWALK).reverse().map(([x,z])=>[x,.078,z]);
const westRaw:Point[]=[
  // NW junction eased on a cosine curve (Jade 2026-12-16: the old
  // two-point jog read as a hard kink beside the palm). The centreline
  // drifts from the boardwalk end (-8.70,-11.04) to the straight west
  // run at x=-8.15 with no bend sharper than ~10 degrees.
  [-8.63,.052,-10.45],[-8.45,.052,-9.85],[-8.26,.052,-9.25],
  [-8.15,.052,-8.5],[-8.15,.052,-7.6],
  [-8.15,.052,-5.4],[-8.15,.052,-3.3],[-8.15,.052,1.4],
  [-8.35,.052,3.5],[-8.85,.052,5.8],[-9.2,.052,7.5],
  [-8.55,.052,9],[-6.9,.052,10.35]
];
// Round the lawn corners without cutting through the fixed junctions.
function rounded(points:Point[],fixed:number[]):Point[]{
  return points.flatMap((p,i)=>{
    if(i===0||i===points.length-1||fixed.includes(i))return [p];
    const a=points[i-1]!,b=points[i+1]!;
    const u=lerp(p,a,Math.min(.25,.48/distance(p,a)));
    const v=lerp(p,b,Math.min(.25,.48/distance(p,b)));
    return [u,lerp(lerp(u,p,.5),lerp(p,v,.5),.5),v];
  });
}
const east=rounded(eastRaw,[0,1,2]);
const west=rounded(westRaw,[3,4]);
export const ISLAND_WALK:readonly Point[]=[...south,...east,...north,...west];
const size=ISLAND_WALK.length,northStart=south.length+east.length,northEnd=northStart+north.length-1;
const at=(i:number)=>ISLAND_WALK[(i+size)%size]!;
const cumulative=[0];
for(let i=0;i<size;i++)cumulative.push(cumulative[i]!+distance(at(i),at(i+1)));
export const WALK_LENGTH=cumulative[size]!;
function offsetPoint(i:number,lane:number):P{
  i=(i+size)%size;
  const a=at(i);
  // Exact edge normals at the existing south avenue and north promenade.
  const prev=i===0?a:i===1?at(0):i===northStart?a:at(i-1);
  const next=i===0?at(1):i===1?a:i===northEnd?a:at(i+1);
  const dx=next[0]-prev[0],dz=next[2]-prev[2],n=lane/Math.hypot(dx,dz);
  return [a[0]+dz*n,a[1],a[2]-dx*n];
}
const width=(i:number)=>i<2?.66:i>=northStart&&i<=northEnd?.535:.46;
const edge=(i:number,side:number)=>offsetPoint(i,side*width((i+size)%size));
export function sampleIslandWalk(distanceAlong:number,lane=0){
  const d=((distanceAlong%WALK_LENGTH)+WALK_LENGTH)%WALK_LENGTH;
  let i=0;while(i<size-1&&d>=cumulative[i+1]!)i++;
  const [x,y,z]=lerp(offsetPoint(i,lane),offsetPoint(i+1,lane),(d-cumulative[i]!)/(cumulative[i+1]!-cumulative[i]!));
  return {x,y,z};
}
// Shop doors face the south avenue. Each target is on the existing
// paved spur, outside the counter, not inside the shop geometry.
export const SHOP_VISITS=[
  {id:"ice",x:SHOP_PLAZA.ice.x-.095,z:15.40,dwell:9},
  {id:"truck",x:SHOP_PLAZA.truck.x,z:12.52,dwell:7},
  {id:"surf",x:SHOP_PLAZA.surf.x,z:12.04,dwell:8},
] as const;
export function sampleShoppingWalk(time:number,actor:number,speed:number,direction:1|-1,offset:number){
  const shop=SHOP_VISITS[actor%SHOP_VISITS.length]!;
  // The first segment of ISLAND_WALK is straight, +x from -4.9.
  const entry=shop.x-south[0]![0],lane=direction*.14;
  const start=sampleIslandWalk(entry,lane);
  const travel=(shop.z-start.z)/speed;
  const loop=WALK_LENGTH/speed;
  const cycle=loop+2*travel+shop.dwell;
  // Stagger the two visitors assigned to each shop by half a cycle.
  const phase=actor<3?0:cycle*.5;
  const raw=time+phase+Math.max(0,offset%3)*.7;
  const t=((raw%cycle)+cycle)%cycle;
  if(t<travel)return {x:shop.x,y:.049,z:start.z+speed*t,yaw:0,walking:true,shopping:false};
  if(t<travel+shop.dwell)return {x:shop.x,y:.049,z:shop.z,yaw:0,walking:false,shopping:true};
  if(t<2*travel+shop.dwell)return {x:shop.x,y:.049,z:shop.z-speed*(t-travel-shop.dwell),yaw:Math.PI,walking:true,shopping:false};
  const d=entry+(t-2*travel-shop.dwell)*speed*direction;
  const p=sampleIslandWalk(d,lane),a=sampleIslandWalk(d-direction*.24,lane),b=sampleIslandWalk(d+direction*.24,lane);
  return {...p,yaw:Math.atan2(b.x-a.x,b.z-a.z),walking:true,shopping:false};
}
function segmentDistance(x:number,z:number,a:Point,b:Point){
  const dx=b[0]-a[0],dz=b[2]-a[2];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz);
}
// Unpaved gate approaches remain clear of randomly scattered vegetation.
const gateClearances:readonly [Point,Point][]=[
  [[.55,.049,7.15],[.55,.049,10.13]],
  [[5.62,.049,2.375],[7.14,.049,2.375]],
  [[-1.8,.049,-7.12],[-1.8,.078,-11.5]],
];
const shopLinks:readonly [number,number,number,number,number][]=[
  [-4.9,-3.85,11.45,15.945,.049],
  [-2.02,-1.06,11.45,12.78,.049],
  [5.38,6.30,11.45,12.13,.049],
  [-6.53,-4.9,13.73,15.31,.050],
];
export function nearIslandWalk(x:number,z:number,r=.8){
  if(ISLAND_WALK.some((a,i)=>segmentDistance(x,z,a,at(i+1))<Math.max(r,width(i)+.12,width((i+1)%size)+.12)))return true;
  const extra=Math.max(.10,r-.66);
  if(gateClearances.some(([a,b])=>segmentDistance(x,z,a,b)<.26+extra))return true;
  if(shopLinks.some(([a,b,c,d])=>Math.hypot(Math.max(a-x,0,x-b),Math.max(c-z,0,z-d))<extra))return true;
  return x>-9.525-extra&&x<-7.65+extra&&z>-8.5-extra&&z<-7.6+extra;
}
// All new pavement is emitted into the existing coastal batch. Adjacent
// strips use their identical boundary vertices; no overlays at junctions.
function band(earth:PaintBatch,a:Point,b:Point,c:Point,d:Point,seed=0,cols=2){
  const n=Math.max(1,Math.ceil((distance(a,c)+distance(b,d))/.98));
  for(let i=0;i<n;i++)for(let j=0;j<cols;j++){
    const left=lerp(a,c,i/n),right=lerp(b,d,i/n);
    const nextL=lerp(a,c,(i+1)/n),nextR=lerp(b,d,(i+1)/n);
    earth.quad(lerp(left,right,j/cols),lerp(left,right,(j+1)/cols),
      lerp(nextL,nextR,(j+1)/cols),lerp(nextL,nextR,j/cols),GARDEN_STONES[(seed+i+j*3)%4]!);
  }
}
export function paveGardenRect(earth:PaintBatch,x0:number,x1:number,z0:number,z1:number,y:number,seed=0){
  band(earth,[x0,y,z0],[x0,y,z1],[x1,y,z0],[x1,y,z1],seed,Math.max(1,Math.ceil((z1-z0)/.49)));
}
export function addIslandWalk(earth:PaintBatch,shore:(a:number)=>number){
  for(let i=0;i<size;i++){
    if(i>=northStart&&i<northEnd)continue; // shared north stone promenade and junction
    band(earth,edge(i,1),edge(i,-1),edge(i+1,1),edge(i+1,-1),i);
  }
  // The south avenue is the spine: each entrance touches its exact edge.
  for(const [x0,x1,z0,z1,y] of shopLinks)paveGardenRect(earth,x0,x1,z0,z1,y);
  // The ring is set away from the parking apron, leaving a green verge
  // on both sides of the dedicated pedestrian connector.
  const park=ISLAND_WALK.indexOf(westRaw[3]!);
  const A=edge(park+1,-1),B=edge(park,-1);
  band(earth,A,B,[-9.525,.0445,A[2]],[-9.525,.0445,B[2]],2);
  // Village pier: the branch replaces the duplicate paving in the old
  // dock builder, and shares the exact outside edge of the ring.
  const pier=ISLAND_WALK.indexOf(eastRaw[1]!);
  const {angle,landBack,half}=MALIBU_VILLAGE_PIER;
  const root=shore(angle)-landBack,ca=Math.cos(angle),sa=Math.sin(angle);
  const P=(u:number,v:number,y:number):P=>[(root+u)*ca-v*sa,y,(root+u)*sa+v*ca];
  const C=P(-1.1,-.64,.065),D=P(-1.1,.64,.065);
  band(earth,edge(pier+1,-1),edge(pier,-1),C,D,2);
  band(earth,C,D,P(0,-half,.08),P(0,half,.08),1);
}
