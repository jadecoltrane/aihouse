import * as T from "three";
import type { PaintBatch } from "./malibu";
import { ISLAND_GRASS } from "./islandGrass";
import { ISLAND_SAND, ISLAND_SAND_WET, islandSandColor } from "./islandSand";

type P=[number,number,number];
// Keep the original beach beneath the lounge and taper into the deck.
const LAND = [
  [-14.1,-4.9,8.0,.011],[-15.9,-4.1,12.65,.018],[-18.2,-3.8,12.5,.028],
  [-19.5,-3.35,10.38,.030],[-20.6,-3.1,9.04,.031],[-22.0,-3.09,8.25,.032],
  [-22.85,-3.02,6.85,.035],[-23.55,-2.98,3.43,.032],
  [-24.12,-2.95,1.93,.008],[-24.60,-2.92,.81,-.015],
  [-25.02,-2.75,.44,-.065],[-25.4,-2.41,.22,-.183],
] as const;
const smooth=(t:number)=>{t=T.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};

// Both terrain batches share the same dry interior. The island's radial
// beach must not run across the headland that continues beyond it.
export function peninsulaLawnWeight(x:number,z:number):number {
  if(z>LAND[0][0] || z<LAND[LAND.length-1]![0])return 0;
  for(let i=1;i<LAND.length;i++){
    const a=LAND[i-1]!,b=LAND[i]!;
    if(z<b[0])continue;
    const t=(z-a[0])/(b[0]-a[0]);
    const left=T.MathUtils.lerp(a[1],b[1],t),right=T.MathUtils.lerp(a[2],b[2],t);
    const shoreDistance=Math.min(x-left,right-x);
    return smooth((shoreDistance-.38)/1.03);
  }
  return 0;
}

export function landGrade(z:number) {
  if(z>=-12.24)return .016;
  if(z>=LAND[0][0])return T.MathUtils.lerp(.016,LAND[0][3],(z+12.24)/(LAND[0][0]+12.24));
  for(let i=1;i<LAND.length;i++){
    const a=LAND[i-1]!,b=LAND[i]!;
    if(z>=b[0])return T.MathUtils.lerp(a[3],b[3],(z-a[0])/(b[0]-a[0]));
  }
  return LAND[LAND.length-1]![3];
}

export function addMalibuPeninsula(earth:PaintBatch,shore?:(a:number)=>number):void {
  const section=[0,.22,.69,1.33] as const;
  const grass=new T.Color(ISLAND_GRASS);
  const wetSand=new T.Color(ISLAND_SAND_WET), drySand=new T.Color(ISLAND_SAND);

  const surface=(i:number,j:number):P=>{
    const [z,l,r,base]=LAND[i]!;
    // Below the ocean at both edges. The shoreline follows the sloping sand,
    // rather than drawing a hard vertical land wall in the shallow water.
    const side=Math.min(j,8-j);
    const depth=side===4?(r-l)*.5:section[side]!*Math.min(1,(r-l)/3.7);
    const Z=z+(i>1&&i<6 ? .17*Math.sin(i*.68+j*.65) : 0);
    const grade=Z===z ? base : landGrade(Z);
    const x=j<4?l+depth:r-depth;
    // At the tip all nine columns dip below the tide.
    const y=Math.min(grade,side===0?-.23:side===1?-.136:side===2?-.053:grade);
    return [x,y,Z];
  };
  // Keep the geometry and overlap height unchanged. Use distance to the
  // actual shoreline for color, instead of tinting whole strips of land.
  const blend=(p:P,c:T.Color):{p:P;c:T.Color}=>{
    if(!shore)return {p,c};
    const [x,y,z]=p,u=Math.hypot(x,z)/shore(Math.atan2(z,x));
    const mainGrade=.016-.172*smooth((u-.840)/.16);
    const islandTint=grass.clone().lerp(islandSandColor(u),smooth((u-.843)/.108)*(1-peninsulaLawnWeight(x,z)));
    // Hide the redundant overlap under dry grass; ease the visible join
    // into the same sand/grass hue, rather than showing a separate patch.
    const hide=1-smooth((u-.86)/.13);
    const yy=T.MathUtils.lerp(y,Math.min(y,mainGrade-.012),hide);
    const match=1-smooth((u-.92)/.13);
    return {p:[x,yy,z],c:c.clone().lerp(islandTint,match)};
  };
  for(let i=1;i<LAND.length;i++)for(let j=1;j<9;j++){
    const corners=[surface(i-1,j-1),surface(i-1,j),surface(i,j),surface(i,j-1)];
    const n=shore&&i<=7?4:1;
    const point=(u:number,v:number)=>{
      const w=[(1-u)*(1-v),u*(1-v),u*v,(1-u)*v];
      const p:P=[0,0,0];
      for(let k=0;k<4;k++){
        for(let d=0;d<3;d++)p[d]!+=corners[k]![d]!*w[k]!;
      }
      const c=wetSand.clone().lerp(drySand,smooth((p[1]+.18)/.19))
        .lerp(grass,peninsulaLawnWeight(p[0],p[2]));
      return blend(p,c);
    };
    for(let a=0;a<n;a++)for(let b=0;b<n;b++){
      const A=point(a/n,b/n),B=point((a+1)/n,b/n),C=point((a+1)/n,(b+1)/n),D=point(a/n,(b+1)/n);
      earth.quad(A.p,B.p,C.p,D.p,A.c,B.c,C.c,D.c);
    }
  }
}
