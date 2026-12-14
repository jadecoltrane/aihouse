import type {PaintBatch} from "./malibu";
import {BOARDWALK} from "./malibuVillageHomes";
type Point=readonly [number,number,number];
const south:Point[]=[[-4.35,.049,10.79],[12.55,.049,10.79]];
const east:Point[]=[[12.9,.052,11.08],[14.82,.052,11.12],[16.95,.058,11.2],[18.55,.052,8.95],[18.45,.052,6.2],[17.85,.052,2.4],[17.75,.052,-1.2],[15.8,.052,-5.2],[12.6,.052,-8.3],[8.6,.052,-8.35],[7.15,.052,-8.95]];
const north:Point[]=Array.from(BOARDWALK).reverse().map(([x,z])=>[x,.078,z]);
const west:Point[]=[[-8.9,.052,-9.8],[-8.75,.052,-7.8],[-8.2,.052,-5],[-8.2,.052,1],[-7.65,.052,3.3],[-7.65,.052,4.5],[-9.5,.052,5.8],[-9.4,.052,7.8],[-8,.052,9.4],[-6.5,.052,10.79]];
export const ISLAND_WALK:readonly Point[]=[...south,...east,...north,...west];
const length=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[2]-a[2]);
const at=(i:number)=>ISLAND_WALK[(i+ISLAND_WALK.length)%ISLAND_WALK.length]!;
// A vertex's lateral offset is shared by both adjacent spans. This avoids
// the sideways snap that a segment-only perpendicular causes at a corner.
function offsetPoint(i:number,lane:number):[number,number,number]{
  const a=at(i),prev=at(i-1),next=at(i+1);
  const dx=next[0]-prev[0],dz=next[2]-prev[2],n=lane/Math.hypot(dx,dz);
  return [a[0]+dz*n,a[1],a[2]-dx*n];
}
const lerpPoint=(a:Point,b:Point,t:number):[number,number,number]=>[
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t
];
const cumulative=[0];
for(let i=0;i<ISLAND_WALK.length;i++)cumulative.push(cumulative[i]!+length(at(i),at(i+1)));
export const WALK_LENGTH=cumulative[cumulative.length-1]!;
export function sampleIslandWalk(distance:number,lane=0){
  const d=((distance%WALK_LENGTH)+WALK_LENGTH)%WALK_LENGTH;
  let i=0;while(i<ISLAND_WALK.length-1&&d>=cumulative[i+1]!)i++;
  const a=offsetPoint(i,lane),b=offsetPoint(i+1,lane);
  const [x,y,z]=lerpPoint(a,b,(d-cumulative[i]!)/(cumulative[i+1]!-cumulative[i]!));
  return {x,y,z};
}
export function addIslandWalk(earth:PaintBatch){
  const tones=[0xf3e2d0,0xf4e5d8,0xeadaca,0xf5e6d7];
  const edge=(i:number,side:number):[number,number,number]=>{
    const p=offsetPoint(i,.39*side);p[1]+=.003;return p;
  };
  // Only build the missing links. The existing promenade and boardwalk
  // cover their own spans, avoiding coincident paving and z-fighting.
  for(let i=0;i<ISLAND_WALK.length;i++){
    if(i===0 || (i>=south.length+east.length&&i<south.length+east.length+north.length-1))continue;
    const a=edge(i,1),b=edge(i,-1),c=edge((i+1)%ISLAND_WALK.length,-1),d=edge((i+1)%ISLAND_WALK.length,1);
    const count=Math.max(1,Math.ceil(length(at(i),at(i+1))/.48));
    for(let k=0;k<count;k++)earth.quad(lerpPoint(a,d,k/count),lerpPoint(b,c,k/count),lerpPoint(b,c,(k+1)/count),lerpPoint(a,d,(k+1)/count),tones[(i+k)%tones.length]!);
  }
  // Connect the last courtyard stepping stone to the north promenade,
  // and the east stepping stones to the raised pool terrace.
  for(const [a,b,width] of [
    [[-1.8,.050,-8.26],[-1.56,.078,-11.46],.32],
    [[6.87,.050,2.375],[7.14,.080,2.375],.24],
  ] as const){
    const dx=b[0]-a[0],dz=b[2]-a[2],n=width/Math.hypot(dx,dz);
    const edge=(p:Point,k:number):[number,number,number]=>[p[0]+dz*n*k,p[1],p[2]-dx*n*k];
    const l=edge(a,1),r=edge(a,-1),u=edge(b,1),v=edge(b,-1);
    const count=Math.max(1,Math.ceil(length(a,b)/.48));
    for(let k=0;k<count;k++)earth.quad(lerpPoint(l,u,k/count),lerpPoint(r,v,k/count),lerpPoint(r,v,(k+1)/count),lerpPoint(l,u,(k+1)/count),tones[k%tones.length]!);
  }
}
