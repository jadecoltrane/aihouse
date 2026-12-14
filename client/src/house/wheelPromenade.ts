import * as T from "three";
import type {PaintBatch} from "./malibu";
import {BAY_WHEEL_PLAZA,bayPlazaPoint} from "./bayWheelPlaza";

type P=[number,number,number];
const deck=BAY_WHEEL_PLAZA.y+.013;
const tip=BAY_WHEEL_PLAZA.dockEnd-.005;
// Start at the west side of the shared pedestrian circuit, south of the
// parking area. Sweep west across the cove rather than north towards the
// road bridge. Reuse the existing wheel landing and leave its side moorings.
const controls:P[]=[
  [-8.53,.058,-5],[-9.65,.060,-4.44],[-12.75,.075,-4.22],
  [-15.1,.115,-4.72],[-17.9,.175,-5.98],[-20.8,.215,-7.65],
  [-24.1,.245,-9.7],[-26.6,.266,-11.9],
  bayPlazaPoint(0,deck,9.75),bayPlazaPoint(0,deck,tip),
];
export function addWheelPromenade(land:PaintBatch,night:PaintBatch,shore:(a:number)=>number){
  const curve=new T.CatmullRomCurve3(controls.map(p=>new T.Vector3(...p)),false,"centripetal");
  const length=curve.getLength(),count=Math.ceil(length/.38);
  const wood=[0xe5c7a6,0xebd0b0,0xe9cbae,0xe1c1a0];
  const cross=(t:number,side:number,dy=0):P=>{
    const p=curve.getPointAt(t),tangent=curve.getTangentAt(t);
    // The last edge exactly matches the existing flared pier.
    if(t>=1)return bayPlazaPoint(-side*(BAY_WHEEL_PLAZA.half+.15),deck+dy,tip);
    const n=Math.hypot(tangent.x,tangent.z);
    const half=T.MathUtils.lerp(.54,BAY_WHEEL_PLAZA.half+.15,T.MathUtils.smoothstep(t,.85,1));
    return [p.x+tangent.z/n*half*side,p.y+dy,p.z-tangent.x/n*half*side];
  };
  const rail=0xfff4e8,skirt=0xc6a486;
  for(let i=0;i<count;i++){
    const a=i/count,b=(i+1)/count,seam=(i+.93)/count;
    // Flush seams rather than open gaps or coplanar overlapping planks.
    for(const [lo,hi,col] of [[a,seam,wood[i%wood.length]!],[seam,b,0xc8ab91]] as const){
      land.quad(cross(lo,1),cross(lo,-1),cross(hi,-1),cross(hi,1),col);
    }
    for(const side of [-1,1]){
      const A=cross(a,side),B=cross(b,side),C=cross(b,side,-.085),D=cross(a,side,-.085);
      if(side===1)land.quad(A,B,C,D,skirt);else land.quad(A,D,C,B,skirt);
    }
  }
  // Low ivory rails only once the path approaches water. No arch, tall
  // towers, road surface or new light sources to compete with the sea bridge.
  const overWater=(t:number)=>{
    const p=curve.getPointAt(t);
    return Math.hypot(p.x,p.z)/shore(Math.atan2(p.z,p.x))>.93;
  };
  const first=Array.from({length:count+1},(_,i)=>i).find(i=>overWater(i/count))??count;
  const posts:number[]=[];
  for(let i=first;i<count;i+=4)posts.push(i);
  if(posts.length&&posts[posts.length-1]!==count)posts.push(count);
  for(const [j,i] of posts.entries()){
    const t=i/count;
    for(const side of [-1,1]){
      const base=cross(t,side),top=cross(t,side,.30);
      // The original pier has its own end posts: meet their rails without
      // placing a post or a piling on top of them.
      if(i<count){
        land.tube([base[0],-.32,base[2]],base,.055,.045,skirt,5);
        land.tube(base,top,.032,.025,rail,6);
        if(j%3===0)night.ball(top[0],top[1]+.024,top[2],.043,.036,.043,0xffdfab);
      }
      if(j+1<posts.length){
        const end=posts[j+1]!;
        for(let k=i;k<end;k++){
          // Follow the arc, keeping the walkway open at both ends.
          land.tube(cross(k/count,side,.29),cross((k+1)/count,side,.29),.021,.021,rail,5,true);
        }
      }
    }
  }
}
