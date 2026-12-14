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
const cumulative=[0];
for(let i=0;i<ISLAND_WALK.length;i++)cumulative.push(cumulative[i]!+length(at(i),at(i+1)));
export const WALK_LENGTH=cumulative[cumulative.length-1]!;
export function sampleIslandWalk(distance:number,lane=0){
  const d=((distance%WALK_LENGTH)+WALK_LENGTH)%WALK_LENGTH;
  let i=0;while(i<ISLAND_WALK.length-1&&d>=cumulative[i+1]!)i++;
  const a=at(i),b=at(i+1),f=(d-cumulative[i]!)/(cumulative[i+1]!-cumulative[i]!);
  const x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f;
  const yaw=Math.atan2(b[0]-a[0],b[2]-a[2]);
  return {x:x+Math.cos(yaw)*lane,y,z:z-Math.sin(yaw)*lane,yaw};
}
export function addIslandWalk(earth:PaintBatch){
  const tones=[0xf3e2d0,0xf4e5d8,0xeadaca,0xf5e6d7];
  const edge=(i:number,side:number):[number,number,number]=>{
    const a=at(i),prev=at(i-1),next=at(i+1);
    const dx=next[0]-prev[0],dz=next[2]-prev[2],n=.39*side/Math.hypot(dx,dz);
    return [a[0]+dz*n,a[1]+.003,a[2]-dx*n];
  };
  // Only build the missing links. The existing promenade and boardwalk
  // cover their own spans, avoiding coincident paving and z-fighting.
  for(let i=0;i<ISLAND_WALK.length;i++){
    if(i===0 || (i>=south.length+east.length&&i<south.length+east.length+north.length-1))continue;
    const a=edge(i,1),b=edge(i,-1),c=edge((i+1)%ISLAND_WALK.length,-1),d=edge((i+1)%ISLAND_WALK.length,1);
    const count=Math.max(1,Math.ceil(length(at(i),at(i+1))/.48));
    const p=(v:typeof a,w:typeof a,t:number):typeof a=>[v[0]+(w[0]-v[0])*t,v[1]+(w[1]-v[1])*t,v[2]+(w[2]-v[2])*t];
    for(let k=0;k<count;k++)earth.quad(p(a,d,k/count),p(b,c,k/count),p(b,c,(k+1)/count),p(a,d,(k+1)/count),tones[(i+k)%tones.length]!);
  }
}
