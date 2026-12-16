import type { PaintBatch } from "./malibu";
import { BOARDWALK, GARDEN_STONES, GARDEN_EDGE, promenadePoint } from "./gardenPaving";
import { LAYOUT } from "./villaConfig";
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
    const radius=Math.min(1.25,.36*distance(p,a),.36*distance(p,b));
    const u=lerp(p,a,radius/distance(p,a)),v=lerp(p,b,radius/distance(p,b));
    const sections=Math.max(3,Math.ceil((distance(u,p)+distance(p,v))/.40));
    return Array.from({length:sections+1},(_,j)=>{
      const t=j/sections;return lerp(lerp(u,p,t),lerp(p,v,t),t);
    });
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
const width=(i:number)=>i<2?.66:i>=northStart&&i<=northEnd?.535:.52;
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
// Real paved connections, terminating on existing surface boundaries.
const northJoin=(x:number):P=>{
  const a=promenadePoint(4,-.535),b=promenadePoint(5,-.535);
  return lerp(a,b,(x-a[0])/(b[0]-a[0]));
};
export const GARDEN_LINKS:readonly (readonly [Point,Point,Point,Point])[]=[
  [[.02,.049,LAYOUT.fence.z1],[1.08,.049,LAYOUT.fence.z1],[-.11,.049,10.13],[1.21,.049,10.13]],
  [[LAYOUT.fence.x1,.049,1.86],[LAYOUT.fence.x1,.049,2.89],[7.14,.080,1.86],[7.14,.080,2.89]],
  [[10.00,.080,7.52],[11.18,.080,7.52],[9.94,.049,10.13],[11.24,.049,10.13]],
  [[-2.32,.049,LAYOUT.fence.z0],[-1.28,.049,LAYOUT.fence.z0],northJoin(-2.39),northJoin(-1.67)],
];
const gateClearances=GARDEN_LINKS.map(([a,b,c,d])=>[lerp(a,b,.5),lerp(c,d,.5)] as const);
const shopLinks:readonly [number,number,number,number,number][]=[
  [-4.9,-3.85,11.45,15.945,.049],
  [-2.02,-1.06,11.45,12.78,.049],
  [5.38,6.30,11.45,12.13,.049],
  [-6.53,-4.9,13.73,15.31,.050],
];
export function nearIslandWalk(x:number,z:number,r=.8){
  if(ISLAND_WALK.some((a,i)=>segmentDistance(x,z,a,at(i+1))<Math.max(r,width(i)+.12,width((i+1)%size)+.12)))return true;
  const extra=Math.max(.10,r-.66);
  if(gateClearances.some(([a,b])=>segmentDistance(x,z,a,b)<.67+extra))return true;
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
// The border is part of the surface rather than a coplanar overlay.
function gardenBand(earth:PaintBatch,a:Point,b:Point,c:Point,d:Point,seed=0){
  const n=Math.max(1,Math.ceil((distance(a,c)+distance(b,d))/1.32));
  const quad=(A:Point,B:Point,C:Point,D:Point,k:number)=>{
    const normal=(B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]);
    if(normal>=0)earth.quad(A,B,C,D,k);
    else earth.quad(D,C,B,A,k);
  };
  for(let i=0;i<n;i++){
    const A=lerp(a,c,i/n),B=lerp(b,d,i/n),C=lerp(a,c,(i+1)/n),D=lerp(b,d,(i+1)/n);
    const cuts=[0,.075,.5,.925,1];
    for(let j=0;j<4;j++){
      const u=cuts[j]!,v=cuts[j+1]!;
      const tint=j===0||j===3?GARDEN_EDGE:GARDEN_STONES[(seed+i+(j===1?0:1))%4]!;
      quad(lerp(A,B,u),lerp(A,B,v),lerp(C,D,v),lerp(C,D,u),tint);
    }
  }
}
export function addIslandWalk(earth:PaintBatch,shore:(a:number)=>number){
  for(let i=0;i<size;i++){
    if(i>=northStart&&i<northEnd)continue;
    gardenBand(earth,edge(i,1),edge(i,-1),edge(i+1,1),edge(i+1,-1),Math.floor(cumulative[i]!/.66));
  }
  for(const [x0,x1,z0,z1,y] of shopLinks)gardenBand(earth,[x0,y,z0],[x1,y,z0],[x0,y,z1],[x1,y,z1]);
  for(const [a,b,c,d] of GARDEN_LINKS)gardenBand(earth,a,b,c,d);
  // The ring is set away from the parking apron, leaving a green verge
  // on both sides of the dedicated pedestrian connector.
  const park=ISLAND_WALK.indexOf(westRaw[3]!);
  const A=edge(park+1,-1),B=edge(park,-1);
  gardenBand(earth,A,B,[-9.525,.0445,A[2]],[-9.525,.0445,B[2]],2);
  // Village pier: the branch replaces the duplicate paving in the old
  // dock builder, and shares the exact outside edge of the ring.
  const pier=ISLAND_WALK.indexOf(eastRaw[1]!);
  const {angle,landBack,half}=MALIBU_VILLAGE_PIER;
  const root=shore(angle)-landBack,ca=Math.cos(angle),sa=Math.sin(angle);
  const P=(u:number,v:number,y:number):P=>[(root+u)*ca-v*sa,y,(root+u)*sa+v*ca];
  const C=P(-1.1,-.64,.065),D=P(-1.1,.64,.065);
  gardenBand(earth,edge(pier+1,-1),edge(pier,-1),C,D,2);
  gardenBand(earth,C,D,P(0,-half,.08),P(0,half,.08),1);
}
